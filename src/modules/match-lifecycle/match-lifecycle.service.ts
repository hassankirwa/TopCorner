import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import {
  AttendanceStatus,
  JoinStatus,
  Match,
  MatchStatus,
  Prisma,
  ScoreStatus,
} from '@prisma/client';
import { Queue } from 'bullmq';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OutboxService } from '../../infra/outbox/outbox.service';
import { AuditService } from '../audit/audit.service';
import { JOBS, QUEUES } from '../../infra/bullmq/queues';
import {
  CompleteMatchDto,
  ConfirmAttendanceDto,
  ConfirmScoreDto,
  RecordGoalDto,
  SubmitScoreDto,
} from './dto/lifecycle.dto';

const SCORE_LOCK_HOURS = 24;
const DISPUTE_THRESHOLD = 0.3;

const ATTENDED: AttendanceStatus[] = [AttendanceStatus.PRESENT, AttendanceStatus.LATE];

@Injectable()
export class MatchLifecycleService {
  private readonly logger = new Logger(MatchLifecycleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    @InjectQueue(QUEUES.LIFECYCLE) private readonly queue: Queue,
  ) {}

  // ── Step 1: completion (spec §15)

  async complete(organizerId: string, matchId: string, dto: CompleteMatchDto): Promise<Match> {
    const match = await this.getAuthorized(organizerId, matchId);
    const completable: MatchStatus[] = [
      MatchStatus.PUBLISHED,
      MatchStatus.FILLING,
      MatchStatus.FULL,
      MatchStatus.CONFIRMED,
      MatchStatus.IN_PROGRESS,
    ];
    if (!completable.includes(match.status)) {
      throw new BadRequestException(`Match is ${match.status} and cannot be completed`);
    }
    if (dto.outcome === 'COMPLETED' && match.startAt > new Date()) {
      throw new BadRequestException('Match has not started yet');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.match.update({
        where: { id: matchId },
        data: { status: dto.outcome as MatchStatus },
      });
      await this.outbox.write(tx, {
        eventType: 'MatchCompleted',
        aggregateType: 'Match',
        aggregateId: matchId,
        payload: { matchId, outcome: dto.outcome, organizerId },
      });
      return result;
    });

    // Reliability recalculation for everyone involved
    const participants = await this.prisma.matchParticipant.findMany({
      where: { matchId },
      select: { playerId: true },
    });
    for (const p of participants) {
      await this.queue.add(JOBS.RECALC_RELIABILITY, { playerId: p.playerId }, { removeOnComplete: true });
    }
    await this.audit.log({
      actorId: organizerId,
      action: 'match.complete',
      entityType: 'Match',
      entityId: matchId,
      after: { outcome: dto.outcome },
    });
    return updated;
  }

  // ── Step 2: final score

  async submitScore(organizerId: string, matchId: string, dto: SubmitScoreDto) {
    const match = await this.getAuthorized(organizerId, matchId);
    if (match.status !== MatchStatus.COMPLETED && match.status !== MatchStatus.WALKOVER) {
      throw new BadRequestException('Mark the match completed before entering the score');
    }
    // Knockout fixtures cannot end level — a winner must advance
    if (
      match.matchType === 'TOURNAMENT' &&
      match.competitionId &&
      dto.teamAScore === dto.teamBScore
    ) {
      throw new BadRequestException('Knockout fixtures cannot end in a draw — record the shootout result');
    }
    const existing = await this.prisma.matchScore.findUnique({ where: { matchId } });
    if (existing && (existing.status === ScoreStatus.LOCKED || existing.status === ScoreStatus.DISPUTED)) {
      throw new BadRequestException(`Score is ${existing.status} and cannot be changed`);
    }
    // Referee-entered scores are official: lock immediately, no player confirmation (spec §22)
    const isReferee = match.refereeId === organizerId;

    const score = await this.prisma.$transaction(async (tx) => {
      const result = await tx.matchScore.upsert({
        where: { matchId },
        create: {
          matchId,
          teamAScore: dto.teamAScore,
          teamBScore: dto.teamBScore,
          enteredById: organizerId,
        },
        update: {
          teamAScore: dto.teamAScore,
          teamBScore: dto.teamBScore,
          status: ScoreStatus.PENDING_CONFIRMATION,
          confirmedCount: 0,
          disputedCount: 0,
        },
      });
      // Re-entering the score resets prior confirmations
      await tx.matchScoreConfirmation.deleteMany({ where: { matchId } });
      await this.outbox.write(tx, {
        eventType: 'ScoreSubmitted',
        aggregateType: 'Match',
        aggregateId: matchId,
        payload: { matchId, teamAScore: dto.teamAScore, teamBScore: dto.teamBScore },
      });
      if (isReferee) {
        await this.lockScoreInTx(tx, matchId);
      }
      return result;
    });

    if (!isReferee) {
      await this.queue.add(
        JOBS.LOCK_SCORE,
        { matchId },
        {
          delay: SCORE_LOCK_HOURS * 3_600_000,
          jobId: `lock-score-${matchId}`,
          removeOnComplete: true,
        },
      );
    }
    return score;
  }

  // ── Step 3: confirmation / dispute

  async confirmScore(playerId: string, matchId: string, dto: ConfirmScoreDto) {
    return this.prisma.$transaction(async (tx) => {
      const score = await tx.matchScore.findUnique({ where: { matchId } });
      if (!score) {
        throw new NotFoundException('No score has been entered for this match');
      }
      if (score.status !== ScoreStatus.PENDING_CONFIRMATION) {
        throw new BadRequestException(`Score is ${score.status}`);
      }
      const participant = await tx.matchParticipant.findUnique({
        where: { matchId_playerId: { matchId, playerId } },
      });
      if (!participant || !ATTENDED.includes(participant.attendanceStatus)) {
        throw new ForbiddenException('Only players who attended can confirm the score');
      }
      const already = await tx.matchScoreConfirmation.findUnique({
        where: { matchId_playerId: { matchId, playerId } },
      });
      if (already) {
        throw new BadRequestException('You have already responded to this score');
      }
      await tx.matchScoreConfirmation.create({
        data: { matchId, playerId, confirmed: dto.confirm },
      });
      const updated = await tx.matchScore.update({
        where: { matchId },
        data: dto.confirm
          ? { confirmedCount: { increment: 1 } }
          : { disputedCount: { increment: 1 } },
      });

      const attendedCount = await tx.matchParticipant.count({
        where: { matchId, attendanceStatus: { in: ATTENDED } },
      });
      if (updated.disputedCount >= Math.max(2, Math.ceil(attendedCount * DISPUTE_THRESHOLD))) {
        await tx.matchScore.update({
          where: { matchId },
          data: { status: ScoreStatus.DISPUTED },
        });
        await this.audit.log(
          {
            actorId: playerId,
            action: 'score.disputed',
            entityType: 'MatchScore',
            entityId: matchId,
            after: { confirmedCount: updated.confirmedCount, disputedCount: updated.disputedCount },
          },
          tx,
        );
        return { status: ScoreStatus.DISPUTED };
      }
      if (updated.confirmedCount > attendedCount / 2) {
        return { status: await this.lockScoreInTx(tx, matchId) };
      }
      return { status: ScoreStatus.PENDING_CONFIRMATION };
    });
  }

  /** Locks the score (majority reached or 24 h elapsed), tallies MVP, triggers rating updates. */
  async lockScore(matchId: string): Promise<void> {
    const score = await this.prisma.matchScore.findUnique({ where: { matchId } });
    if (!score || score.status === ScoreStatus.LOCKED || score.status === ScoreStatus.DISPUTED) {
      return;
    }
    await this.prisma.$transaction(async (tx) => {
      await this.lockScoreInTx(tx, matchId);
    });
  }

  private async lockScoreInTx(tx: Prisma.TransactionClient, matchId: string): Promise<ScoreStatus> {
    await tx.matchScore.update({
      where: { matchId },
      data: { status: ScoreStatus.LOCKED, lockedAt: new Date() },
    });
    await this.reconcileGoalsInTx(tx, matchId);
    await this.outbox.write(tx, {
      eventType: 'ScoreConfirmed',
      aggregateType: 'Match',
      aggregateId: matchId,
      payload: { matchId },
    });
    this.logger.log(`Score locked for match ${matchId}`);
    return ScoreStatus.LOCKED;
  }

  // ── Step 4: attendance confirmation

  async confirmAttendance(organizerId: string, matchId: string, dto: ConfirmAttendanceDto) {
    const match = await this.getOwned(organizerId, matchId);
    if (
      match.status !== MatchStatus.COMPLETED &&
      match.status !== MatchStatus.WALKOVER &&
      match.status !== MatchStatus.ABANDONED &&
      match.status !== MatchStatus.IN_PROGRESS
    ) {
      throw new BadRequestException('Attendance can be confirmed once the match has started');
    }

    const results: { playerId: string; status: AttendanceStatus }[] = [];
    await this.prisma.$transaction(async (tx) => {
      for (const entry of dto.entries) {
        const participant = await tx.matchParticipant.findUnique({
          where: { matchId_playerId: { matchId, playerId: entry.playerId } },
        });
        if (!participant || participant.joinStatus !== JoinStatus.APPROVED) {
          continue;
        }
        await tx.matchParticipant.update({
          where: { id: participant.id },
          data: { attendanceStatus: entry.status },
        });
        results.push({ playerId: entry.playerId, status: entry.status });
      }
      await this.outbox.write(tx, {
        eventType: 'AttendanceConfirmed',
        aggregateType: 'Match',
        aggregateId: matchId,
        payload: { matchId, entries: results },
      });
    });

    for (const r of results) {
      await this.queue.add(JOBS.RECALC_RELIABILITY, { playerId: r.playerId }, { removeOnComplete: true });
    }
    await this.audit.log({
      actorId: organizerId,
      action: 'match.confirm_attendance',
      entityType: 'Match',
      entityId: matchId,
      after: { entries: results },
    });
    return { updated: results.length };
  }

  // ── Step 5: goals + reconciliation (spec §15)

  async recordGoal(actorId: string, matchId: string, dto: RecordGoalDto) {
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new NotFoundException('Match not found');
    }
    if (match.status !== MatchStatus.COMPLETED && match.status !== MatchStatus.WALKOVER) {
      throw new BadRequestException('Goals can be recorded after the match is completed');
    }
    // Allowed recorders: organizer or player self-entry (captains arrive in Phase 3)
    if (actorId !== match.organizerId && actorId !== dto.playerId) {
      throw new ForbiddenException('Only the organizer or the player themselves can record goals');
    }
    const participant = await this.prisma.matchParticipant.findUnique({
      where: { matchId_playerId: { matchId, playerId: dto.playerId } },
    });
    if (!participant || !ATTENDED.includes(participant.attendanceStatus)) {
      throw new BadRequestException('Goals can only be recorded for players who attended');
    }

    const goal = await this.prisma.goal.upsert({
      where: {
        matchId_playerId_team: { matchId, playerId: dto.playerId, team: dto.team },
      },
      create: {
        matchId,
        playerId: dto.playerId,
        team: dto.team,
        count: dto.count,
        recordedBy: actorId,
      },
      update: { count: dto.count, recordedBy: actorId, confirmed: false },
    });
    await this.reconcileGoals(matchId);
    return goal;
  }

  async getGoals(matchId: string) {
    const [score, goals] = await Promise.all([
      this.prisma.matchScore.findUnique({ where: { matchId } }),
      this.prisma.goal.findMany({
        where: { matchId },
        include: { player: { select: { profile: { select: { displayName: true } } } } },
      }),
    ]);
    const reconciled = goals.length > 0 && goals.every((g) => g.confirmed);
    return {
      reconciled,
      score: score ? { teamAScore: score.teamAScore, teamBScore: score.teamBScore, status: score.status } : null,
      // Individual totals stay unpublished until sums match the final score (spec §15)
      goals: reconciled
        ? goals.map((g) => ({
            playerId: g.playerId,
            displayName: g.player.profile?.displayName,
            team: g.team,
            count: g.count,
          }))
        : [],
    };
  }

  /** Sum of recorded player goals per team must equal the final score (spec §15). */
  private async reconcileGoals(matchId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.reconcileGoalsInTx(tx, matchId);
    });
  }

  private async reconcileGoalsInTx(tx: Prisma.TransactionClient, matchId: string): Promise<void> {
    const [score, goals] = await Promise.all([
      tx.matchScore.findUnique({ where: { matchId } }),
      tx.goal.findMany({ where: { matchId } }),
    ]);
    if (!score || goals.length === 0) {
      return;
    }
    const sumA = goals.filter((g) => g.team === 'A').reduce((s, g) => s + g.count, 0);
    const sumB = goals.filter((g) => g.team === 'B').reduce((s, g) => s + g.count, 0);
    const matches = sumA === score.teamAScore && sumB === score.teamBScore;
    await tx.goal.updateMany({ where: { matchId }, data: { confirmed: matches } });
  }

  private async getOwned(organizerId: string, matchId: string): Promise<Match> {
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new NotFoundException('Match not found');
    }
    if (match.organizerId !== organizerId) {
      throw new ForbiddenException('Only the organizer can do this');
    }
    return match;
  }

  /** Organizer, or the assigned referee on competition fixtures (spec §22/§24). */
  private async getAuthorized(actorId: string, matchId: string): Promise<Match> {
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new NotFoundException('Match not found');
    }
    const isReferee = match.competitionId !== null && match.refereeId === actorId;
    if (match.organizerId !== actorId && !isReferee) {
      throw new ForbiddenException('Only the organizer or assigned referee can do this');
    }
    return match;
  }
}
