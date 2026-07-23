import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { BookingStatus, PitchStatus, VenueStatus } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';

/** Kenya has no DST; all venue-local times are UTC+3. */
export const VENUE_UTC_OFFSET = '+03:00';

export interface Slot {
  pitchId: string;
  pitchName: string;
  startAt: Date;
  endAt: Date;
  durationMinutes: number;
  price: number;
  currency: string;
  /** Occupancy-based adjustment applied to this slot's price, if any. */
  dynamicPricing: 'PEAK' | 'LAST_MINUTE' | null;
}

@Injectable()
export class AvailabilityService {
  constructor(private readonly prisma: PrismaService) {}

  private localDayOfWeek(date: string): number {
    return new Date(`${date}T12:00:00${VENUE_UTC_OFFSET}`).getUTCDay();
  }

  private slotDate(date: string, time: string): Date {
    return new Date(`${date}T${time}:00${VENUE_UTC_OFFSET}`);
  }

  /**
   * Expands availability rules for one calendar date (venue-local) into
   * concrete slots, removing blackouts and slots taken by live bookings
   * (spec §6 availability rule).
   */
  async getVenueAvailability(venueId: string, date: string, pitchId?: string): Promise<Slot[]> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new BadRequestException('date must be YYYY-MM-DD');
    }
    const venue = await this.prisma.venue.findUnique({
      where: { id: venueId },
      include: {
        pitches: {
          where: { status: PitchStatus.ACTIVE, ...(pitchId ? { id: pitchId } : {}) },
          include: { availabilityRules: { where: { active: true } } },
        },
      },
    });
    if (!venue || venue.status !== VenueStatus.ACTIVE) {
      throw new NotFoundException('Venue not found or inactive');
    }

    const dayOfWeek = this.localDayOfWeek(date);
    const dayStart = this.slotDate(date, '00:00');
    const dayEnd = new Date(dayStart.getTime() + 24 * 3_600_000);
    const now = new Date();
    const pitchIds = venue.pitches.map((p) => p.id);

    const [blackouts, bookings] = await Promise.all([
      this.prisma.pitchBlackout.findMany({
        where: { pitchId: { in: pitchIds }, startAt: { lt: dayEnd }, endAt: { gt: dayStart } },
      }),
      this.prisma.booking.findMany({
        where: {
          pitchId: { in: pitchIds },
          startAt: { lt: dayEnd },
          endAt: { gt: dayStart },
          OR: [
            { status: { in: [BookingStatus.PAYMENT_PENDING, BookingStatus.CONFIRMED] } },
            { status: BookingStatus.HELD, holdExpiresAt: { gt: now } },
          ],
        },
        select: { pitchId: true, startAt: true, endAt: true },
      }),
    ]);

    const overlaps = (aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) =>
      aStart < bEnd && bStart < aEnd;

    const slots: Slot[] = [];
    for (const pitch of venue.pitches) {
      // Occupancy for dynamic pricing: booked slots ÷ total rule slots for
      // this pitch-day (expired holds excluded — `bookings` is live-only).
      let totalSlots = 0;
      for (const rule of pitch.availabilityRules.filter((r) => r.dayOfWeek === dayOfWeek)) {
        const windowMinutes =
          (this.slotDate(date, rule.endTime).getTime() -
            this.slotDate(date, rule.startTime).getTime()) /
          60_000;
        totalSlots += Math.floor(windowMinutes / rule.slotDurationMinutes);
      }
      const bookedSlots = bookings.filter((b) => b.pitchId === pitch.id).length;
      const occupancyPercent = totalSlots > 0 ? (bookedSlots / totalSlots) * 100 : 0;

      for (const rule of pitch.availabilityRules.filter((r) => r.dayOfWeek === dayOfWeek)) {
        let cursor = this.slotDate(date, rule.startTime);
        const windowEnd = this.slotDate(date, rule.endTime);
        const step = rule.slotDurationMinutes * 60_000;
        while (cursor.getTime() + step <= windowEnd.getTime()) {
          const slotStart = new Date(cursor);
          const slotEnd = new Date(cursor.getTime() + step);
          cursor = slotEnd;
          if (slotStart <= now) {
            continue;
          }
          const blocked =
            blackouts.some(
              (b) => b.pitchId === pitch.id && overlaps(slotStart, slotEnd, b.startAt, b.endAt),
            ) ||
            bookings.some(
              (b) => b.pitchId === pitch.id && overlaps(slotStart, slotEnd, b.startAt, b.endAt),
            );
          if (blocked) {
            continue;
          }

          let price = Number(rule.priceOverride ?? pitch.basePrice);
          let dynamicPricing: Slot['dynamicPricing'] = null;
          if (pitch.dynamicPricingEnabled) {
            const hoursUntilStart = (slotStart.getTime() - now.getTime()) / 3_600_000;
            if (occupancyPercent > pitch.peakOccupancyThreshold) {
              price = Math.round(price * (1 + pitch.peakSurchargePercent / 100));
              dynamicPricing = 'PEAK';
            } else if (
              hoursUntilStart <= pitch.lastMinuteWindowHours &&
              occupancyPercent < 40
            ) {
              price = Math.round(price * (1 - pitch.lastMinuteDiscountPercent / 100));
              dynamicPricing = 'LAST_MINUTE';
            }
          }

          slots.push({
            pitchId: pitch.id,
            pitchName: pitch.name,
            startAt: slotStart,
            endAt: slotEnd,
            durationMinutes: rule.slotDurationMinutes,
            price,
            currency: 'KES',
            dynamicPricing,
          });
        }
      }
    }
    return slots.sort(
      (a, b) => a.startAt.getTime() - b.startAt.getTime() || a.pitchName.localeCompare(b.pitchName),
    );
  }

  /** Validates that a specific requested range matches an offered slot. */
  async assertSlotOffered(pitchId: string, startAt: Date, endAt: Date): Promise<Slot> {
    const pitch = await this.prisma.pitch.findUnique({
      where: { id: pitchId },
      select: { venueId: true },
    });
    if (!pitch) {
      throw new NotFoundException('Pitch not found');
    }
    // Venue-local calendar date of the slot start
    const local = new Date(startAt.getTime() + 3 * 3_600_000);
    const date = local.toISOString().slice(0, 10);
    const slots = await this.getVenueAvailability(pitch.venueId, date, pitchId);
    const slot = slots.find(
      (s) => s.startAt.getTime() === startAt.getTime() && s.endAt.getTime() === endAt.getTime(),
    );
    if (!slot) {
      throw new BadRequestException('Requested slot is not available');
    }
    return slot;
  }
}
