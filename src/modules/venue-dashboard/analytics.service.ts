import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { BookingStatus } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';

const REVENUE_STATUSES: BookingStatus[] = [BookingStatus.CONFIRMED, BookingStatus.COMPLETED];

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Venue analytics (spec §31 Phase 4): utilization, revenue, peak hours. */
  async analytics(venueId: string, from: Date, to: Date) {
    if (to <= from) {
      throw new BadRequestException('to must be after from');
    }
    const venue = await this.prisma.venue.findUnique({
      where: { id: venueId },
      include: {
        owner: { select: { payoutProfile: { select: { platformFeePercent: true } } } },
        pitches: { include: { availabilityRules: { where: { active: true } } } },
      },
    });
    if (!venue) {
      throw new NotFoundException('Venue not found');
    }

    const bookings = await this.prisma.booking.findMany({
      where: { venueId, startAt: { gte: from, lt: to } },
      select: {
        startAt: true,
        endAt: true,
        durationMinutes: true,
        status: true,
        subtotal: true,
        serviceFee: true,
        total: true,
        userId: true,
      },
    });

    // Available slot-hours per day from weekly rules (venue-local weekday, UTC+3)
    const dayMs = 24 * 3_600_000;
    const days: string[] = [];
    for (let t = from.getTime(); t < to.getTime(); t += dayMs) {
      days.push(new Date(t + 3 * 3_600_000).toISOString().slice(0, 10));
    }
    const availableHoursByDay = new Map<string, number>();
    for (const day of days) {
      const weekday = new Date(`${day}T12:00:00+03:00`).getUTCDay();
      let hours = 0;
      for (const pitch of venue.pitches) {
        for (const rule of pitch.availabilityRules.filter((r) => r.dayOfWeek === weekday)) {
          const [sh, sm] = rule.startTime.split(':').map(Number);
          const [eh, em] = rule.endTime.split(':').map(Number);
          hours += (eh * 60 + em - (sh * 60 + sm)) / 60;
        }
      }
      availableHoursByDay.set(day, hours);
    }

    const feePercent = venue.owner.payoutProfile?.platformFeePercent ?? null;
    const byDay = new Map<
      string,
      { bookedHours: number; gross: number; ownerShare: number; platformShare: number }
    >();
    const peakHours = new Array<number>(24).fill(0);
    const statusBreakdown: Record<string, number> = {};
    const customers = new Map<string, number>();

    for (const b of bookings) {
      statusBreakdown[b.status] = (statusBreakdown[b.status] ?? 0) + 1;
      const localStart = new Date(b.startAt.getTime() + 3 * 3_600_000);
      const day = localStart.toISOString().slice(0, 10);
      const entry = byDay.get(day) ?? { bookedHours: 0, gross: 0, ownerShare: 0, platformShare: 0 };
      if (REVENUE_STATUSES.includes(b.status)) {
        entry.bookedHours += b.durationMinutes / 60;
        const gross = Number(b.total);
        const base = Number(b.subtotal);
        const owner = feePercent === null ? 0 : (base * (100 - feePercent)) / 100;
        entry.gross += gross;
        entry.ownerShare += owner;
        entry.platformShare += gross - owner;
        peakHours[localStart.getUTCHours()] += 1;
        customers.set(b.userId, (customers.get(b.userId) ?? 0) + 1);
      }
      byDay.set(day, entry);
    }

    const series = days.map((day) => {
      const entry = byDay.get(day) ?? { bookedHours: 0, gross: 0, ownerShare: 0, platformShare: 0 };
      const available = availableHoursByDay.get(day) ?? 0;
      return {
        date: day,
        availableHours: available,
        bookedHours: Math.round(entry.bookedHours * 10) / 10,
        utilization: available > 0 ? Math.round((entry.bookedHours / available) * 100) / 100 : 0,
        gross: Math.round(entry.gross * 100) / 100,
        ownerShare: Math.round(entry.ownerShare * 100) / 100,
        platformShare: Math.round(entry.platformShare * 100) / 100,
      };
    });

    const repeatCustomers = [...customers.values()].filter((count) => count > 1).length;
    return {
      from,
      to,
      series,
      totals: {
        gross: Math.round(series.reduce((s, d) => s + d.gross, 0) * 100) / 100,
        ownerShare: Math.round(series.reduce((s, d) => s + d.ownerShare, 0) * 100) / 100,
        platformShare: Math.round(series.reduce((s, d) => s + d.platformShare, 0) * 100) / 100,
        averageUtilization:
          series.length > 0
            ? Math.round((series.reduce((s, d) => s + d.utilization, 0) / series.length) * 100) / 100
            : 0,
      },
      peakHours: peakHours
        .map((count, hour) => ({ hour, bookings: count }))
        .filter((h) => h.bookings > 0),
      statusBreakdown,
      uniqueCustomers: customers.size,
      repeatCustomers,
    };
  }
}
