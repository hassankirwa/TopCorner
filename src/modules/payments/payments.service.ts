import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  BookingStatus,
  ParticipantPaymentStatus,
  PaymentIntent,
  PaymentPurpose,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OutboxService } from '../../infra/outbox/outbox.service';
import {
  PAYMENT_PROVIDER,
  PaymentChannel,
  PaymentProvider,
  WebhookEvent,
} from './payment-provider.interface';

export interface CreateIntentParams {
  userId: string;
  purpose: PaymentPurpose;
  amount: Prisma.Decimal | number;
  currency?: string;
  bookingId?: string;
  matchId?: string;
  channel?: PaymentChannel;
  idempotencyKey?: string;
  expiresAt?: Date;
  /** Split payment: owner's Paystack subaccount + the platform's share. */
  subaccountCode?: string;
  splitPlatformPercent?: number;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
  ) {}

  async createIntent(params: CreateIntentParams): Promise<PaymentIntent> {
    if (params.idempotencyKey) {
      const existing = await this.prisma.paymentIntent.findUnique({
        where: { idempotencyKey: params.idempotencyKey },
      });
      if (existing) {
        return existing;
      }
    }

    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: params.userId } });
    const amount = new Prisma.Decimal(params.amount);
    if (amount.lte(0)) {
      throw new BadRequestException('Payment amount must be positive');
    }
    const reference = `tc_${randomUUID().replace(/-/g, '')}`;
    const currency = params.currency ?? 'KES';

    const { authorizationUrl } = await this.provider.initialize({
      reference,
      // Paystack requires an email; fall back to a phone-derived alias.
      email: user.email ?? `${(user.phone ?? user.id).replace(/\+/g, '')}@players.topcorner.app`,
      amountMinor: amount.mul(100).toNumber(),
      currency,
      channel: params.channel,
      subaccountCode: params.subaccountCode,
      metadata: {
        purpose: params.purpose,
        bookingId: params.bookingId,
        matchId: params.matchId,
        userId: params.userId,
      },
    });

    return this.prisma.paymentIntent.create({
      data: {
        userId: params.userId,
        purpose: params.purpose,
        bookingId: params.bookingId,
        matchId: params.matchId,
        channel: params.channel,
        amount,
        currency,
        status: PaymentStatus.PENDING,
        providerReference: reference,
        authorizationUrl,
        idempotencyKey: params.idempotencyKey,
        expiresAt: params.expiresAt,
        subaccountCode: params.subaccountCode,
        splitPlatformPercent: params.splitPlatformPercent,
      },
    });
  }

  async getIntent(userId: string, id: string): Promise<PaymentIntent> {
    const intent = await this.prisma.paymentIntent.findFirst({ where: { id, userId } });
    if (!intent) {
      throw new NotFoundException('Payment not found');
    }
    return intent;
  }

  /** Re-checks the provider for the current status (useful when webhooks lag). */
  async verifyIntent(userId: string, id: string): Promise<PaymentIntent> {
    const intent = await this.getIntent(userId, id);
    if (intent.status !== PaymentStatus.PENDING || !intent.providerReference) {
      return intent;
    }
    const { status } = await this.provider.verify(intent.providerReference);
    if (status === 'success') {
      return this.markSucceeded(intent.providerReference);
    }
    if (status === 'failed') {
      return this.markFailed(intent.providerReference, 'Provider reported failure');
    }
    return intent;
  }

  async handleWebhook(event: WebhookEvent): Promise<void> {
    if (event.event === 'charge.success') {
      await this.markSucceeded(event.reference);
    } else if (event.event === 'charge.failed') {
      await this.markFailed(event.reference, 'charge.failed webhook');
    } else {
      this.logger.log(`Ignoring webhook event ${event.event}`);
    }
  }

  async refundIntent(intentId: string, reason: string): Promise<void> {
    const intent = await this.prisma.paymentIntent.findUnique({ where: { id: intentId } });
    if (!intent || intent.status !== PaymentStatus.SUCCESS || !intent.providerReference) {
      return;
    }
    await this.provider.refund(intent.providerReference);
    await this.prisma.paymentIntent.update({
      where: { id: intent.id },
      data: { status: PaymentStatus.REFUNDED, failureReason: reason },
    });
  }

  private async markSucceeded(reference: string): Promise<PaymentIntent> {
    return this.prisma.$transaction(async (tx) => {
      const intent = await tx.paymentIntent.findUnique({
        where: { providerReference: reference },
      });
      if (!intent) {
        throw new NotFoundException(`Unknown payment reference ${reference}`);
      }
      if (intent.status === PaymentStatus.SUCCESS) {
        return intent; // idempotent webhook redelivery
      }

      const updated = await tx.paymentIntent.update({
        where: { id: intent.id },
        data: { status: PaymentStatus.SUCCESS },
      });

      if (intent.purpose === PaymentPurpose.BOOKING && intent.bookingId) {
        await tx.booking.update({
          where: { id: intent.bookingId },
          data: {
            status: BookingStatus.CONFIRMED,
            paymentStatus: PaymentStatus.SUCCESS,
            holdExpiresAt: null,
          },
        });
        await this.outbox.write(tx, {
          eventType: 'BookingConfirmed',
          aggregateType: 'Booking',
          aggregateId: intent.bookingId,
          payload: { bookingId: intent.bookingId, userId: intent.userId },
        });
      }

      if (intent.purpose === PaymentPurpose.MATCH_FEE && intent.matchId) {
        await tx.matchParticipant.updateMany({
          where: { matchId: intent.matchId, playerId: intent.userId },
          data: { paymentStatus: ParticipantPaymentStatus.PAID, paymentDeadline: null },
        });

        // Split booking: confirm the turf booking once shares cover its total
        const match = await tx.match.findUnique({
          where: { id: intent.matchId },
          select: { splitBooking: true, bookingId: true },
        });
        if (match?.splitBooking && match.bookingId) {
          const booking = await tx.booking.findUniqueOrThrow({ where: { id: match.bookingId } });
          if (booking.status === BookingStatus.HELD) {
            const paid = await tx.paymentIntent.aggregate({
              where: { matchId: intent.matchId, status: PaymentStatus.SUCCESS },
              _sum: { amount: true },
            });
            const collected = paid._sum.amount ?? new Prisma.Decimal(0);
            if (collected.gte(booking.total)) {
              await tx.booking.update({
                where: { id: booking.id },
                data: {
                  status: BookingStatus.CONFIRMED,
                  paymentStatus: PaymentStatus.SUCCESS,
                  holdExpiresAt: null,
                },
              });
              await this.outbox.write(tx, {
                eventType: 'BookingConfirmed',
                aggregateType: 'Booking',
                aggregateId: booking.id,
                payload: {
                  bookingId: booking.id,
                  userId: booking.userId,
                  fundedBySplit: true,
                  matchId: intent.matchId,
                },
              });
              this.logger.log(
                `Split booking ${booking.id} fully funded (${collected.toString()}/${booking.total.toString()})`,
              );
            }
          }
        }
      }

      await this.outbox.write(tx, {
        eventType: 'PaymentSucceeded',
        aggregateType: 'PaymentIntent',
        aggregateId: intent.id,
        payload: {
          intentId: intent.id,
          userId: intent.userId,
          purpose: intent.purpose,
          bookingId: intent.bookingId,
          matchId: intent.matchId,
          amount: intent.amount.toString(),
        },
      });
      return updated;
    });
  }

  private async markFailed(reference: string, reason: string): Promise<PaymentIntent> {
    const intent = await this.prisma.paymentIntent.findUnique({
      where: { providerReference: reference },
    });
    if (!intent || intent.status !== PaymentStatus.PENDING) {
      if (!intent) throw new NotFoundException(`Unknown payment reference ${reference}`);
      return intent;
    }
    return this.prisma.paymentIntent.update({
      where: { id: intent.id },
      data: { status: PaymentStatus.FAILED, failureReason: reason },
    });
  }
}
