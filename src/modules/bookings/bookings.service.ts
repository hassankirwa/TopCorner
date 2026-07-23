import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { Booking, BookingStatus, PaymentPurpose, PaymentStatus, Prisma } from '@prisma/client';
import { Queue } from 'bullmq';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OutboxService } from '../../infra/outbox/outbox.service';
import { AuditService } from '../audit/audit.service';
import { AvailabilityService } from '../availability/availability.service';
import { PaymentsService } from '../payments/payments.service';
import { PayoutsService } from '../payouts/payouts.service';
import { JOBS, QUEUES } from '../../infra/bullmq/queues';
import { CancelBookingDto, HoldBookingDto, PayBookingDto } from './dto/booking.dto';

const VALID_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  DRAFT: [BookingStatus.HELD, BookingStatus.CANCELLED],
  HELD: [BookingStatus.PAYMENT_PENDING, BookingStatus.CONFIRMED, BookingStatus.CANCELLED, BookingStatus.EXPIRED],
  PAYMENT_PENDING: [BookingStatus.CONFIRMED, BookingStatus.CANCELLED, BookingStatus.EXPIRED],
  CONFIRMED: [BookingStatus.COMPLETED, BookingStatus.CANCELLED, BookingStatus.REFUNDED],
  CANCELLED: [BookingStatus.REFUNDED],
  COMPLETED: [],
  EXPIRED: [],
  REFUNDED: [],
};

function newBookingReference(): string {
  return `TC-${randomBytes(4).toString('hex').toUpperCase()}`;
}

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly availability: AvailabilityService,
    private readonly payments: PaymentsService,
    private readonly payouts: PayoutsService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
    @InjectQueue(QUEUES.BOOKINGS) private readonly queue: Queue,
  ) {}

  assertTransition(from: BookingStatus, to: BookingStatus): void {
    if (!VALID_TRANSITIONS[from].includes(to)) {
      throw new BadRequestException(`Cannot move booking from ${from} to ${to}`);
    }
  }

  /**
   * Reserves a slot with a temporary hold (spec §6). The DB exclusion
   * constraint guarantees no two live bookings overlap — a losing race
   * surfaces as a 409 via the Prisma exception filter.
   */
  async hold(userId: string, dto: HoldBookingDto): Promise<Booking> {
    if (dto.endAt <= dto.startAt) {
      throw new BadRequestException('endAt must be after startAt');
    }
    const slot = await this.availability.assertSlotOffered(dto.pitchId, dto.startAt, dto.endAt);
    const pitch = await this.prisma.pitch.findUniqueOrThrow({
      where: { id: dto.pitchId },
      include: { venue: true },
    });

    const holdMinutes = this.config.get<number>('BOOKING_HOLD_TTL_MINUTES')!;
    const holdExpiresAt = new Date(Date.now() + holdMinutes * 60_000);
    const subtotal = new Prisma.Decimal(slot.price);

    const booking = await this.prisma.booking.create({
      data: {
        bookingReference: newBookingReference(),
        userId,
        venueId: pitch.venueId,
        pitchId: dto.pitchId,
        startAt: dto.startAt,
        endAt: dto.endAt,
        durationMinutes: Math.round((dto.endAt.getTime() - dto.startAt.getTime()) / 60_000),
        subtotal,
        fees: 0,
        total: subtotal,
        currency: slot.currency,
        status: BookingStatus.HELD,
        holdExpiresAt,
      },
    });

    await this.queue.add(
      JOBS.EXPIRE_BOOKING_HOLD,
      { bookingId: booking.id },
      { delay: holdMinutes * 60_000 + 5_000, removeOnComplete: true },
    );
    return booking;
  }

  async pay(userId: string, bookingId: string, dto: PayBookingDto) {
    const booking = await this.getOwned(userId, bookingId);
    if (booking.status !== BookingStatus.HELD && booking.status !== BookingStatus.PAYMENT_PENDING) {
      throw new BadRequestException(`Booking is ${booking.status}, not payable`);
    }
    if (booking.holdExpiresAt && booking.holdExpiresAt < new Date()) {
      throw new BadRequestException('Hold has expired — start a new booking');
    }

    const timeoutMinutes = this.config.get<number>('MATCH_PAYMENT_TIMEOUT_MINUTES')!;
    const newExpiry = new Date(Date.now() + timeoutMinutes * 60_000);

    // 90/10 split to the venue owner's subaccount when a payout profile exists
    const split = await this.payouts.splitForVenue(booking.venueId);

    const intent = await this.payments.createIntent({
      userId,
      purpose: PaymentPurpose.BOOKING,
      bookingId: booking.id,
      amount: booking.total,
      currency: booking.currency,
      channel: dto.channel ?? 'card',
      idempotencyKey: dto.idempotencyKey,
      expiresAt: newExpiry,
      subaccountCode: split?.subaccountCode,
      splitPlatformPercent: split?.platformFeePercent,
    });

    this.assertTransition(booking.status, BookingStatus.PAYMENT_PENDING);
    await this.prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: BookingStatus.PAYMENT_PENDING,
        paymentStatus: PaymentStatus.PENDING,
        holdExpiresAt: newExpiry,
      },
    });
    await this.queue.add(
      JOBS.EXPIRE_BOOKING_HOLD,
      { bookingId: booking.id },
      { delay: timeoutMinutes * 60_000 + 5_000, removeOnComplete: true },
    );

    return {
      bookingId: booking.id,
      paymentIntentId: intent.id,
      authorizationUrl: intent.authorizationUrl,
      amount: intent.amount,
      currency: intent.currency,
      channel: intent.channel,
      payout: split ? 'SPLIT_TO_OWNER' : 'PLATFORM_HELD',
    };
  }

  /** Manual confirmation — only free bookings or already-paid ones. */
  async confirm(userId: string, bookingId: string): Promise<Booking> {
    const booking = await this.getOwned(userId, bookingId);
    this.assertTransition(booking.status, BookingStatus.CONFIRMED);
    const isFree = booking.total.lte(0);
    if (!isFree && booking.paymentStatus !== PaymentStatus.SUCCESS) {
      throw new BadRequestException('Booking must be paid before confirmation');
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.booking.update({
        where: { id: booking.id },
        data: { status: BookingStatus.CONFIRMED, holdExpiresAt: null },
      });
      await this.outbox.write(tx, {
        eventType: 'BookingConfirmed',
        aggregateType: 'Booking',
        aggregateId: booking.id,
        payload: { bookingId: booking.id, userId },
      });
      return result;
    });
    return updated;
  }

  async cancel(userId: string, bookingId: string, dto: CancelBookingDto): Promise<Booking> {
    const booking = await this.getOwned(userId, bookingId);
    this.assertTransition(booking.status, BookingStatus.CANCELLED);
    const wasPaid = booking.paymentStatus === PaymentStatus.SUCCESS;

    const updated = await this.prisma.booking.update({
      where: { id: booking.id },
      data: { status: BookingStatus.CANCELLED, cancelledAt: new Date() },
    });
    await this.audit.log({
      actorId: userId,
      action: 'booking.cancel',
      entityType: 'Booking',
      entityId: booking.id,
      before: { status: booking.status },
      after: { status: BookingStatus.CANCELLED, reason: dto.reason },
    });

    if (wasPaid) {
      const intent = await this.prisma.paymentIntent.findFirst({
        where: { bookingId: booking.id, status: PaymentStatus.SUCCESS },
      });
      if (intent) {
        await this.payments.refundIntent(intent.id, dto.reason ?? 'Booking cancelled');
        await this.prisma.booking.update({
          where: { id: booking.id },
          data: { status: BookingStatus.REFUNDED, paymentStatus: PaymentStatus.REFUNDED },
        });
      }
    }
    return updated;
  }

  async get(userId: string, bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        venue: { select: { id: true, name: true, address: true, city: true } },
        pitch: { select: { id: true, name: true, surfaceType: true } },
        paymentIntents: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!booking || booking.userId !== userId) {
      throw new NotFoundException('Booking not found');
    }
    return booking;
  }

  private async getOwned(userId: string, bookingId: string): Promise<Booking> {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) {
      throw new NotFoundException('Booking not found');
    }
    if (booking.userId !== userId) {
      throw new ForbiddenException('Not your booking');
    }
    return booking;
  }
}
