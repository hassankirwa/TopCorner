import { Injectable, Logger } from '@nestjs/common';
import { AttendanceStatus, JoinStatus, MatchStatus } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OutboxService } from '../../infra/outbox/outbox.service';

const WINDOW_MATCHES = 20;
const WINDOW_DAYS = 90;
const LATE_CANCEL_DEFAULT_HOURS = 6;
const STREAK_BONUS_PER_MATCH = 2;
const STREAK_BONUS_MAX = 10;

/**
 * Reliability scoring (spec §14): separate from skill, rolling window so old
 * behavior does not punish forever, no-show as the strongest penalty.
 */
@Injectable()
export class ReliabilityService {
  private readonly logger = new Logger(ReliabilityService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
  ) {}

  async recalculate(playerId: string): Promise<void> {
    const since = new Date(Date.now() - WINDOW_DAYS * 24 * 3_600_000);
    const participations = await this.prisma.matchParticipant.findMany({
      where: {
        playerId,
        match: { startAt: { gte: since, lte: new Date() } },
        joinStatus: { in: [JoinStatus.APPROVED, JoinStatus.CANCELLED, JoinStatus.REMOVED] },
      },
      include: {
        match: { select: { startAt: true, status: true, cancellationDeadline: true } },
      },
      orderBy: { match: { startAt: 'desc' } },
      take: WINDOW_MATCHES,
    });

    // Matches cancelled by the organizer/venue never penalize players (spec §14)
    const relevant = participations.filter(
      (p) =>
        p.match.status !== MatchStatus.CANCELLED &&
        p.cancellationReason !== 'ORGANIZER_CANCELLED',
    );

    let attended = 0;
    let late = 0;
    let noShow = 0;
    let lateCancel = 0;
    let joined = 0;

    for (const p of relevant) {
      if (p.joinStatus === JoinStatus.CANCELLED && p.cancellationAt) {
        const deadline =
          p.match.cancellationDeadline ??
          new Date(p.match.startAt.getTime() - LATE_CANCEL_DEFAULT_HOURS * 3_600_000);
        if (p.cancellationAt > deadline) {
          lateCancel += 1; // late cancellation: moderate penalty
        }
        continue; // early cancellation: little or no penalty
      }
      joined += 1;
      switch (p.attendanceStatus) {
        case AttendanceStatus.PRESENT:
          attended += 1;
          break;
        case AttendanceStatus.LATE:
          attended += 1;
          late += 1;
          break;
        case AttendanceStatus.NO_SHOW:
          noShow += 1;
          break;
        // ABSENT/EXCUSED/UNKNOWN: no penalty (organizer decision / unresolved)
      }
    }

    // Streak bonus: consecutive attended matches, most recent first
    let streakBonus = 0;
    for (const p of relevant.filter((r) => r.joinStatus === JoinStatus.APPROVED)) {
      if (
        p.attendanceStatus === AttendanceStatus.PRESENT ||
        p.attendanceStatus === AttendanceStatus.LATE
      ) {
        streakBonus = Math.min(STREAK_BONUS_MAX, streakBonus + STREAK_BONUS_PER_MATCH);
      } else if (p.attendanceStatus === AttendanceStatus.NO_SHOW) {
        break;
      }
    }

    const score = Math.max(
      0,
      Math.min(100, 100 - noShow * 15 - lateCancel * 5 - late * 2 + streakBonus),
    );
    const attendanceRate = joined > 0 ? attended / joined : 0;

    await this.prisma.reliabilityStat.upsert({
      where: { playerId },
      create: {
        playerId,
        matchesJoined: joined,
        matchesAttended: attended,
        lateCount: late,
        lateCancelCount: lateCancel,
        noShowCount: noShow,
        attendanceRate,
        reliabilityScore: score,
      },
      update: {
        matchesJoined: joined,
        matchesAttended: attended,
        lateCount: late,
        lateCancelCount: lateCancel,
        noShowCount: noShow,
        attendanceRate,
        reliabilityScore: score,
      },
    });
    await this.outbox.writeNow({
      eventType: 'ReliabilityUpdated',
      aggregateType: 'Player',
      aggregateId: playerId,
      payload: { playerId, reliabilityScore: score, attendanceRate },
    });
    this.logger.log(`Reliability for ${playerId}: ${score} (${attended}/${joined} attended)`);
  }
}
