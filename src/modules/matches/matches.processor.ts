import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  JoinStatus,
  MatchStatus,
  ParticipantPaymentStatus,
  PaymentStatus,
} from '@prisma/client';
import { Job, Queue } from 'bullmq';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OutboxService } from '../../infra/outbox/outbox.service';
import { PaymentsService } from '../payments/payments.service';
import { JOBS, QUEUES } from '../../infra/bullmq/queues';

const REMINDER_LEAD_MINUTES = 120;

@Injectable()
@Processor(QUEUES.MATCHES)
export class MatchesProcessor extends WorkerHost {
  private readonly logger = new Logger(MatchesProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly payments: PaymentsService,
    @InjectQueue(QUEUES.MATCHES) private readonly queue: Queue,
  ) {
    super();
  }

  /** Schedule the pre-kickoff reminder when a match goes live. */
  @OnEvent('MatchPublished')
  async onMatchPublished(event: { payload: { matchId: string; startAt: string } }): Promise<void> {
    const delay = new Date(event.payload.startAt).getTime() - REMINDER_LEAD_MINUTES * 60_000 - Date.now();
    if (delay > 0) {
      await this.queue.add(
        JOBS.MATCH_REMINDER,
        { matchId: event.payload.matchId },
        { delay, removeOnComplete: true, jobId: `reminder-${event.payload.matchId}` },
      );
    }
  }

  async process(job: Job): Promise<void> {
    switch (job.name) {
      case JOBS.EXPIRE_UNPAID_SLOT:
        return this.expireUnpaidSlot(job.data as { matchId: string; playerId: string });
      case JOBS.PROMOTE_WAITLIST:
        return this.promoteWaitlist((job.data as { matchId: string }).matchId);
      case JOBS.MATCH_REMINDER:
        return this.sendReminder((job.data as { matchId: string }).matchId);
      case JOBS.FUNDING_DEADLINE:
        return this.enforceFundingDeadline(job.data as { matchId: string; bookingId: string });
    }
  }

  /**
   * Fully-funded-or-refunded split bookings: at the deadline, an underfunded
   * booking is released, every paid share is refunded, and the match is
   * cancelled without penalizing players.
   */
  async enforceFundingDeadline({ matchId, bookingId }: { matchId: string; bookingId: string }) {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking || booking.status !== 'HELD') {
      return; // fully funded (CONFIRMED) or already released
    }
    const paidIntents = await this.prisma.paymentIntent.findMany({
      where: { matchId, status: PaymentStatus.SUCCESS },
      select: { id: true },
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.booking.update({
        where: { id: bookingId },
        data: { status: 'EXPIRED' },
      });
      await tx.paymentIntent.updateMany({
        where: { matchId, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.CANCELLED, failureReason: 'Split funding deadline passed' },
      });
      await tx.match.update({ where: { id: matchId }, data: { status: MatchStatus.CANCELLED } });
      await tx.matchParticipant.updateMany({
        where: {
          matchId,
          joinStatus: { in: [JoinStatus.APPROVED, JoinStatus.WAITLISTED, JoinStatus.REQUESTED] },
        },
        data: { joinStatus: JoinStatus.CANCELLED, cancellationReason: 'FUNDING_FAILED' },
      });
      await this.outbox.write(tx, {
        eventType: 'MatchCancelled',
        aggregateType: 'Match',
        aggregateId: matchId,
        payload: { matchId, reason: 'SPLIT_FUNDING_FAILED' },
      });
    });

    for (const intent of paidIntents) {
      await this.payments.refundIntent(intent.id, 'Split booking not fully funded');
    }
    this.logger.log(
      `Split booking ${bookingId} underfunded at deadline — released, ${paidIntents.length} share(s) refunded`,
    );
  }

  /** Releases a slot whose match fee was not paid in time (spec §19). */
  private async expireUnpaidSlot({ matchId, playerId }: { matchId: string; playerId: string }) {
    await this.prisma.$transaction(async (tx) => {
      const participant = await tx.matchParticipant.findUnique({
        where: { matchId_playerId: { matchId, playerId } },
      });
      const expirable =
        participant &&
        participant.joinStatus === JoinStatus.APPROVED &&
        participant.paymentStatus === ParticipantPaymentStatus.PENDING &&
        participant.paymentDeadline !== null &&
        participant.paymentDeadline <= new Date();
      if (!expirable) {
        return;
      }
      await tx.matchParticipant.update({
        where: { id: participant.id },
        data: {
          joinStatus: JoinStatus.REMOVED,
          cancellationAt: new Date(),
          cancellationReason: 'PAYMENT_TIMEOUT',
        },
      });
      if (participant.assignedPositionGroup) {
        await tx.matchPositionRequirement.updateMany({
          where: { matchId, positionGroup: participant.assignedPositionGroup, filledCount: { gt: 0 } },
          data: { filledCount: { decrement: 1 } },
        });
      }
      await tx.paymentIntent.updateMany({
        where: { matchId, userId: playerId, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.CANCELLED, failureReason: 'Payment window expired' },
      });
      const match = await tx.match.findUniqueOrThrow({ where: { id: matchId } });
      if (match.status === MatchStatus.FULL) {
        await tx.match.update({ where: { id: matchId }, data: { status: MatchStatus.FILLING } });
      }
      this.logger.log(`Released unpaid slot for player ${playerId} in match ${matchId}`);
    });
    await this.promoteWaitlist(matchId);
  }

  /** Moves the earliest waitlisted player into a freed seat (spec §23 WAITLIST_PROMOTED). */
  private async promoteWaitlist(matchId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM matches WHERE id = ${matchId} FOR UPDATE`;
      const match = await tx.match.findUnique({ where: { id: matchId } });
      if (!match || (match.status !== MatchStatus.FILLING && match.status !== MatchStatus.PUBLISHED)) {
        return;
      }
      const approvedCount = await tx.matchParticipant.count({
        where: { matchId, joinStatus: JoinStatus.APPROVED },
      });
      if (approvedCount >= match.playerCapacity) {
        return;
      }
      const next = await tx.matchParticipant.findFirst({
        where: { matchId, joinStatus: JoinStatus.WAITLISTED },
        orderBy: { waitlistPosition: 'asc' },
      });
      if (!next) {
        return;
      }
      const paymentRequired = match.pricePerPlayer.gt(0);
      await tx.matchParticipant.update({
        where: { id: next.id },
        data: {
          joinStatus: JoinStatus.APPROVED,
          waitlistPosition: null,
          paymentStatus: paymentRequired
            ? ParticipantPaymentStatus.PENDING
            : ParticipantPaymentStatus.NOT_REQUIRED,
          paymentDeadline: paymentRequired ? new Date(Date.now() + 15 * 60_000) : null,
        },
      });
      if (approvedCount + 1 >= match.playerCapacity) {
        await tx.match.update({ where: { id: matchId }, data: { status: MatchStatus.FULL } });
      }
      await this.outbox.write(tx, {
        eventType: 'PlayerWaitlistPromoted',
        aggregateType: 'Match',
        aggregateId: matchId,
        payload: { matchId, playerId: next.playerId, organizerId: match.organizerId },
      });
      this.logger.log(`Promoted player ${next.playerId} from waitlist in match ${matchId}`);
    });
  }

  private async sendReminder(matchId: string): Promise<void> {
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (
      !match ||
      match.status === MatchStatus.CANCELLED ||
      match.status === MatchStatus.COMPLETED
    ) {
      return;
    }
    await this.outbox.writeNow({
      eventType: 'MatchReminderDue',
      aggregateType: 'Match',
      aggregateId: matchId,
      payload: { matchId, startAt: match.startAt.toISOString() },
    });
  }
}
