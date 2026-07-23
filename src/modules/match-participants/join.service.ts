import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import {
  JoinStatus,
  Match,
  MatchPositionRequirement,
  MatchStatus,
  MatchVisibility,
  ParticipantPaymentStatus,
  PaymentPurpose,
  PlayerProfile,
  PositionGroup,
  PositionMode,
  Prisma,
  SkillMode,
  UserStatus,
} from '@prisma/client';
import { Queue } from 'bullmq';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OutboxService } from '../../infra/outbox/outbox.service';
import { AuditService } from '../audit/audit.service';
import { MatchesService } from '../matches/matches.service';
import { PaymentsService } from '../payments/payments.service';
import { PayoutsService } from '../payouts/payouts.service';
import { JOBS, QUEUES } from '../../infra/bullmq/queues';
import { JoinOutcome, JoinResult } from './join.types';

const ACTIVE_JOIN_STATUSES: JoinStatus[] = [
  JoinStatus.REQUESTED,
  JoinStatus.APPROVED,
  JoinStatus.WAITLISTED,
];

const JOINABLE_MATCH_STATUSES: MatchStatus[] = [
  MatchStatus.PUBLISHED,
  MatchStatus.FILLING,
  MatchStatus.FULL, // still joinable onto the waitlist
];

interface PositionAllocation {
  group: PositionGroup | null;
  source: 'PRIMARY' | 'SECONDARY' | 'FLEX' | 'ANY' | 'NONE';
}

@Injectable()
export class JoinService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
    private readonly matches: MatchesService,
    private readonly payouts: PayoutsService,
    @InjectQueue(QUEUES.MATCHES) private readonly matchQueue: Queue,
  ) {}

  /** The 18-step join pipeline (spec §10). */
  async join(
    playerId: string,
    matchId: string,
    desiredPosition?: PositionGroup,
  ): Promise<JoinOutcome> {
    const warnings: string[] = [];

    // Steps 1–2: player is active and not suspended
    const user = await this.prisma.user.findUnique({
      where: { id: playerId },
      include: { profile: true },
    });
    if (!user || user.status !== UserStatus.ACTIVE) {
      return { result: JoinResult.REJECTED_SUSPENDED, warnings };
    }
    const profile = user.profile;
    if (!profile?.primaryPositionGroup) {
      throw new BadRequestException('Complete your football profile before joining matches');
    }

    // Step 3 (visibility): FRIENDS/TEAM gates need service lookups — resolve
    // before entering the row-locked transaction.
    const visibilityCheck = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { visibility: true, organizerId: true },
    });
    if (!visibilityCheck) {
      throw new NotFoundException('Match not found');
    }
    if (
      visibilityCheck.visibility !== MatchVisibility.PUBLIC &&
      !(await this.matches.canViewNonPublicMatch(visibilityCheck, playerId))
    ) {
      throw new ForbiddenException('This match is invite-only');
    }

    const outcome = await this.prisma.$transaction(
      async (tx) => {
        // Serialize concurrent joins per match (steps 12–13 need this).
        await tx.$queryRaw`SELECT id FROM matches WHERE id = ${matchId} FOR UPDATE`;

        const match = await tx.match.findUnique({
          where: { id: matchId },
          include: { positionRequirements: true },
        });
        if (!match) {
          throw new NotFoundException('Match not found');
        }

        // Step 3: match joinable
        if (!JOINABLE_MATCH_STATUSES.includes(match.status)) {
          throw new BadRequestException(`Match is ${match.status} and cannot be joined`);
        }

        // Step 4: join deadline
        if (match.joinDeadline && match.joinDeadline < new Date()) {
          throw new BadRequestException('Join deadline has passed');
        }

        // Step 5: not already joined
        const existing = await tx.matchParticipant.findUnique({
          where: { matchId_playerId: { matchId, playerId } },
        });
        if (existing && ACTIVE_JOIN_STATUSES.includes(existing.joinStatus)) {
          throw new ConflictException('You have already joined this match');
        }

        // Step 6: no overlapping confirmed match or booking
        await this.assertNoScheduleConflict(tx, playerId, match);

        // Step 8: skill rule
        const skill = this.evaluateSkill(match, profile, await this.averageRating(tx, matchId));
        if (skill.reject) {
          return { result: JoinResult.REJECTED_SKILL, warnings: skill.warnings } as JoinOutcome;
        }
        warnings.push(...skill.warnings);

        // Step 10: capacity
        const approvedCount = await tx.matchParticipant.count({
          where: { matchId, joinStatus: JoinStatus.APPROVED },
        });
        const isFull = approvedCount >= match.playerCapacity;

        // Step 9: position availability (only matters if a seat is available)
        const allocation = isFull
          ? ({ group: null, source: 'NONE' } as PositionAllocation)
          : this.allocatePosition(match, match.positionRequirements, profile, desiredPosition);
        if (!isFull && allocation.source === 'NONE' && match.positionMode === PositionMode.STRICT) {
          return { result: JoinResult.REJECTED_POSITION, warnings } as JoinOutcome;
        }

        // Step 11: organizer approval / step 12–13: reserve slots
        const needsApproval = skill.pendingApproval;
        const paymentRequired = match.pricePerPlayer.gt(0);
        const paymentTimeoutMinutes = this.config.get<number>('MATCH_PAYMENT_TIMEOUT_MINUTES')!;
        const paymentDeadline = paymentRequired
          ? new Date(Date.now() + paymentTimeoutMinutes * 60_000)
          : null;

        let joinStatus: JoinStatus;
        let result: JoinResult;
        let waitlistPosition: number | null = null;

        if (needsApproval) {
          joinStatus = JoinStatus.REQUESTED;
          result = JoinResult.PENDING_ORGANIZER;
        } else if (isFull) {
          joinStatus = JoinStatus.WAITLISTED;
          const lastPos = await tx.matchParticipant.aggregate({
            where: { matchId, joinStatus: JoinStatus.WAITLISTED },
            _max: { waitlistPosition: true },
          });
          waitlistPosition = (lastPos._max.waitlistPosition ?? 0) + 1;
          result = JoinResult.WAITLISTED;
        } else {
          joinStatus = JoinStatus.APPROVED;
          result =
            allocation.source === 'PRIMARY'
              ? JoinResult.APPROVED_PRIMARY
              : allocation.source === 'SECONDARY'
                ? JoinResult.APPROVED_SECONDARY
                : allocation.source === 'FLEX'
                  ? JoinResult.APPROVED_FLEX
                  : JoinResult.APPROVED_OPEN;
        }

        const participantData = {
          joinStatus,
          preferredPositionGroup: profile.primaryPositionGroup,
          assignedPositionGroup: joinStatus === JoinStatus.APPROVED ? allocation.group : null,
          paymentStatus:
            joinStatus === JoinStatus.APPROVED && paymentRequired
              ? ParticipantPaymentStatus.PENDING
              : ParticipantPaymentStatus.NOT_REQUIRED,
          paymentDeadline: joinStatus === JoinStatus.APPROVED ? paymentDeadline : null,
          waitlistPosition,
          joinSource: 'SELF',
          cancellationAt: null,
          cancellationReason: null,
        };
        const participant = existing
          ? await tx.matchParticipant.update({ where: { id: existing.id }, data: participantData })
          : await tx.matchParticipant.create({ data: { matchId, playerId, ...participantData } });

        // Reserve the position slot
        if (joinStatus === JoinStatus.APPROVED && allocation.group) {
          const requirement = match.positionRequirements.find(
            (r) => r.positionGroup === allocation.group,
          );
          if (requirement) {
            await tx.matchPositionRequirement.update({
              where: { id: requirement.id },
              data: { filledCount: { increment: 1 } },
            });
          }
        }

        // Step 15: recalc fill state
        if (joinStatus === JoinStatus.APPROVED) {
          const newCount = approvedCount + 1;
          const newStatus =
            newCount >= match.playerCapacity ? MatchStatus.FULL : MatchStatus.FILLING;
          if (match.status !== newStatus) {
            await tx.match.update({ where: { id: matchId }, data: { status: newStatus } });
          }
        }

        // Step 17 (via outbox) + 18: events & audit
        const eventType =
          result === JoinResult.PENDING_ORGANIZER
            ? 'PlayerJoinRequested'
            : result === JoinResult.WAITLISTED
              ? 'PlayerWaitlisted'
              : 'PlayerJoinedMatch';
        await this.outbox.write(tx, {
          eventType,
          aggregateType: 'Match',
          aggregateId: matchId,
          payload: {
            matchId,
            playerId,
            organizerId: match.organizerId,
            result,
            assignedPositionGroup: allocation.group,
          },
        });
        await this.audit.log(
          {
            actorId: playerId,
            action: 'match.join',
            entityType: 'MatchParticipant',
            entityId: participant.id,
            after: { result, joinStatus },
          },
          tx,
        );

        return {
          result,
          participantId: participant.id,
          assignedPositionGroup: allocation.group,
          waitlistPosition,
          warnings,
          payment: { required: paymentRequired && joinStatus === JoinStatus.APPROVED },
        } as JoinOutcome;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );

    // Step 14: payment intent (external call — outside the transaction)
    if (outcome.payment?.required && outcome.participantId) {
      const match = await this.prisma.match.findUniqueOrThrow({ where: { id: matchId } });
      const timeout = this.config.get<number>('MATCH_PAYMENT_TIMEOUT_MINUTES')!;
      await this.matchQueue.add(
        JOBS.EXPIRE_UNPAID_SLOT,
        { matchId, playerId },
        { delay: timeout * 60_000 + 5_000, removeOnComplete: true },
      );
      try {
        // Split-booking shares are paid to the venue owner (90/10), exactly
        // like a direct booking payment; ordinary match fees stay unsplit.
        const split =
          match.splitBooking && match.venueId
            ? await this.payouts.splitForVenue(match.venueId)
            : null;
        const intent = await this.payments.createIntent({
          userId: playerId,
          purpose: PaymentPurpose.MATCH_FEE,
          matchId,
          amount: match.pricePerPlayer,
          currency: match.currency,
          idempotencyKey: `match-fee:${matchId}:${playerId}`,
          subaccountCode: split?.subaccountCode,
          splitPlatformPercent: split?.platformFeePercent,
        });
        outcome.payment = {
          required: true,
          paymentIntentId: intent.id,
          authorizationUrl: intent.authorizationUrl,
          deadline: intent.expiresAt ?? undefined,
        };
      } catch {
        // The slot is reserved either way; the player can retry payment before
        // the deadline, after which the slot is released by the timeout job.
        outcome.warnings.push(
          'Slot reserved, but the payment could not be initiated — retry payment before the deadline',
        );
      }
    }
    return outcome;
  }

  async leave(playerId: string, matchId: string): Promise<{ left: boolean }> {
    const context = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM matches WHERE id = ${matchId} FOR UPDATE`;
      const participant = await tx.matchParticipant.findUnique({
        where: { matchId_playerId: { matchId, playerId } },
        include: { match: true },
      });
      if (!participant || !ACTIVE_JOIN_STATUSES.includes(participant.joinStatus)) {
        throw new NotFoundException('You are not in this match');
      }
      if (
        participant.match.status === MatchStatus.COMPLETED ||
        participant.match.status === MatchStatus.IN_PROGRESS
      ) {
        throw new BadRequestException('Match has already started');
      }
      const wasApproved = participant.joinStatus === JoinStatus.APPROVED;

      await tx.matchParticipant.update({
        where: { id: participant.id },
        data: {
          joinStatus: JoinStatus.CANCELLED,
          cancellationAt: new Date(),
          cancellationReason: 'PLAYER_LEFT',
        },
      });
      // Split booking: refund a paid share if the turf is not yet fully funded
      if (participant.match.splitBooking) {
        await tx.paymentIntent.updateMany({
          where: { matchId, userId: playerId, status: 'PENDING' },
          data: { status: 'CANCELLED', failureReason: 'Player left before paying' },
        });
      }
      if (wasApproved && participant.assignedPositionGroup) {
        await tx.matchPositionRequirement.updateMany({
          where: { matchId, positionGroup: participant.assignedPositionGroup, filledCount: { gt: 0 } },
          data: { filledCount: { decrement: 1 } },
        });
      }
      if (wasApproved && participant.match.status === MatchStatus.FULL) {
        await tx.match.update({ where: { id: matchId }, data: { status: MatchStatus.FILLING } });
      }
      await this.outbox.write(tx, {
        eventType: 'PlayerLeftMatch',
        aggregateType: 'Match',
        aggregateId: matchId,
        payload: { matchId, playerId, organizerId: participant.match.organizerId },
      });
      return {
        splitBooking: participant.match.splitBooking,
        bookingId: participant.match.bookingId,
      };
    });

    // Split booking, not yet fully funded: refund an already-paid share
    // (external provider call — outside the transaction).
    if (context.splitBooking && context.bookingId) {
      const booking = await this.prisma.booking.findUnique({
        where: { id: context.bookingId },
        select: { status: true },
      });
      if (booking?.status === 'HELD') {
        const paidIntent = await this.prisma.paymentIntent.findFirst({
          where: { matchId, userId: playerId, status: 'SUCCESS' },
        });
        if (paidIntent) {
          await this.payments.refundIntent(paidIntent.id, 'Left match before turf was funded');
        }
      }
    }

    // Promote the first waitlisted player, if any, outside the main transaction.
    await this.matchQueue.add(JOBS.PROMOTE_WAITLIST, { matchId }, { removeOnComplete: true });
    return { left: true };
  }

  /** Organizer decision on a REQUESTED (pending-approval) participant. */
  async decide(
    organizerId: string,
    matchId: string,
    playerId: string,
    approve: boolean,
  ): Promise<{ joinStatus: JoinStatus }> {
    return this.prisma.$transaction(async (tx) => {
      const match = await tx.match.findUnique({ where: { id: matchId } });
      if (!match) {
        throw new NotFoundException('Match not found');
      }
      if (match.organizerId !== organizerId) {
        throw new ForbiddenException('Only the organizer can approve join requests');
      }
      const participant = await tx.matchParticipant.findUnique({
        where: { matchId_playerId: { matchId, playerId } },
      });
      if (!participant || participant.joinStatus !== JoinStatus.REQUESTED) {
        throw new BadRequestException('No pending request for this player');
      }
      const joinStatus = approve ? JoinStatus.APPROVED : JoinStatus.REJECTED;
      await tx.matchParticipant.update({
        where: { id: participant.id },
        data: {
          joinStatus,
          organizerApprovedAt: approve ? new Date() : null,
          paymentStatus:
            approve && match.pricePerPlayer.gt(0)
              ? ParticipantPaymentStatus.PENDING
              : participant.paymentStatus,
        },
      });
      await this.outbox.write(tx, {
        eventType: approve ? 'PlayerJoinedMatch' : 'PlayerJoinRejected',
        aggregateType: 'Match',
        aggregateId: matchId,
        payload: { matchId, playerId, organizerId, viaApproval: true },
      });
      await this.audit.log(
        {
          actorId: organizerId,
          action: approve ? 'match.approve_join' : 'match.reject_join',
          entityType: 'MatchParticipant',
          entityId: participant.id,
        },
        tx,
      );
      return { joinStatus };
    });
  }

  // ── Internals

  private async assertNoScheduleConflict(
    tx: Prisma.TransactionClient,
    playerId: string,
    match: Match,
  ): Promise<void> {
    const overlappingMatch = await tx.matchParticipant.findFirst({
      where: {
        playerId,
        joinStatus: JoinStatus.APPROVED,
        match: {
          id: { not: match.id },
          status: { in: [MatchStatus.FILLING, MatchStatus.FULL, MatchStatus.CONFIRMED, MatchStatus.PUBLISHED] },
          startAt: { lt: match.endAt },
          endAt: { gt: match.startAt },
        },
      },
    });
    if (overlappingMatch) {
      throw new ConflictException('You have another match at this time');
    }
    const overlappingBooking = await tx.booking.findFirst({
      where: {
        userId: playerId,
        status: 'CONFIRMED',
        startAt: { lt: match.endAt },
        endAt: { gt: match.startAt },
      },
    });
    if (overlappingBooking) {
      throw new ConflictException('You have a booking at this time');
    }
  }

  private async averageRating(tx: Prisma.TransactionClient, matchId: string): Promise<number | null> {
    const rows = await tx.matchParticipant.findMany({
      where: { matchId, joinStatus: JoinStatus.APPROVED },
      select: { player: { select: { profile: { select: { verifiedRating: true } } } } },
    });
    const ratings = rows
      .map((r) => r.player.profile?.verifiedRating)
      .filter((v): v is number => typeof v === 'number');
    if (ratings.length === 0) {
      return null;
    }
    return ratings.reduce((a, b) => a + b, 0) / ratings.length;
  }

  /** Skill enforcement per mode (spec §4). */
  private evaluateSkill(
    match: Match,
    profile: PlayerProfile,
    matchAverage: number | null,
  ): { reject: boolean; pendingApproval: boolean; warnings: string[] } {
    const warnings: string[] = [];
    const rating = profile.verifiedRating;
    const inRange =
      rating === null ||
      ((match.minRating === null || rating >= match.minRating) &&
        (match.maxRating === null || rating <= match.maxRating));

    switch (match.skillMode) {
      case SkillMode.OPEN:
        return { reject: false, pendingApproval: false, warnings };
      case SkillMode.BEGINNER_FRIENDLY:
        if (rating !== null && rating >= 4.0) {
          warnings.push('This is a beginner-friendly match — please keep it casual');
        }
        return { reject: false, pendingApproval: false, warnings };
      case SkillMode.RANGE_SOFT:
        if (!inRange) {
          warnings.push('Your rating is outside the suggested range for this match');
        }
        return { reject: false, pendingApproval: false, warnings };
      case SkillMode.RANGE_STRICT:
        return { reject: !inRange, pendingApproval: false, warnings };
      case SkillMode.ORGANIZER_APPROVAL:
        return { reject: false, pendingApproval: true, warnings };
      case SkillMode.BALANCED: {
        if (rating !== null && matchAverage !== null && Math.abs(rating - matchAverage) > 0.8) {
          return { reject: true, pendingApproval: false, warnings };
        }
        return { reject: false, pendingApproval: false, warnings };
      }
      case SkillMode.COMPETITIVE: {
        if (!inRange || rating === null || profile.ratingConfidence === 'LOW') {
          return { reject: true, pendingApproval: false, warnings };
        }
        return { reject: false, pendingApproval: false, warnings };
      }
    }
  }

  /** Position assignment order (spec §8). */
  private allocatePosition(
    match: Match,
    requirements: MatchPositionRequirement[],
    profile: PlayerProfile,
    desiredPosition?: PositionGroup,
  ): PositionAllocation {
    const open = (r: MatchPositionRequirement) => r.filledCount < r.requiredCount;

    // The player explicitly picked a slot — honor it when the match is open or
    // that group still has an open seat (this is the only path that assigns GK).
    if (desiredPosition) {
      if (match.positionMode === PositionMode.OPEN || requirements.length === 0) {
        return { group: desiredPosition, source: 'ANY' };
      }
      const chosen = requirements.find((r) => r.positionGroup === desiredPosition && open(r));
      if (chosen) {
        return { group: chosen.positionGroup, source: 'PRIMARY' };
      }
      // Chosen slot is full → fall through to normal auto-allocation.
    }

    if (match.positionMode === PositionMode.OPEN || requirements.length === 0) {
      return { group: profile.primaryPositionGroup, source: 'ANY' };
    }
    const primary = profile.primaryPositionGroup!;

    // 1. Primary position
    const primarySlot = requirements.find((r) => r.positionGroup === primary && open(r));
    if (primarySlot) {
      return { group: primarySlot.positionGroup, source: 'PRIMARY' };
    }
    // 2. Secondary positions in preference order
    for (const secondary of profile.secondaryPositionGroups) {
      const slot = requirements.find((r) => r.positionGroup === secondary && open(r));
      if (slot) {
        return { group: slot.positionGroup, source: 'SECONDARY' };
      }
    }
    // 3. FLEX: any open non-GK slot (GK stays opt-in, spec §3)
    if (profile.positionFlexibility || primary === PositionGroup.FLEX) {
      const flexSlot = requirements.find((r) => r.positionGroup !== PositionGroup.GK && open(r));
      if (flexSlot) {
        return { group: flexSlot.positionGroup, source: 'FLEX' };
      }
    }
    // 4. Any available non-strict slot (never auto-assign GK)
    if (match.positionMode !== PositionMode.STRICT) {
      const anySlot = requirements.find(
        (r) => !r.strict && r.positionGroup !== PositionGroup.GK && open(r),
      );
      if (anySlot) {
        return { group: anySlot.positionGroup, source: 'ANY' };
      }
      // No structured slot open, but the match is not strict — join unassigned.
      return { group: primary, source: 'ANY' };
    }
    return { group: null, source: 'NONE' };
  }
}
