import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceStatus,
  MatchStatus,
  Prisma,
  RatingConfidence,
  RatingStatus,
  ScoreStatus,
} from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OutboxService } from '../../infra/outbox/outbox.service';
import { SubmitRatingsDto } from './dto/lifecycle.dto';

const ATTENDED: AttendanceStatus[] = [AttendanceStatus.PRESENT, AttendanceStatus.LATE];

/** K-factor by rating confidence: provisional ratings move fast, settled ones slowly. */
const K_FACTOR: Record<RatingConfidence, number> = {
  LOW: 0.4,
  MEDIUM: 0.25,
  HIGH: 0.12,
};

const RESULT_DELTA = { WIN: 0.3, DRAW: 0, LOSS: -0.3 } as const;

@Injectable()
export class RatingsService {
  private readonly logger = new Logger(RatingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
  ) {}

  /** Peer feedback rules per spec §16. */
  async submit(raterId: string, matchId: string, dto: SubmitRatingsDto) {
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new NotFoundException('Match not found');
    }
    if (match.status !== MatchStatus.COMPLETED && match.status !== MatchStatus.WALKOVER) {
      throw new BadRequestException('Ratings open after the match is completed');
    }
    const rater = await this.prisma.matchParticipant.findUnique({
      where: { matchId_playerId: { matchId, playerId: raterId } },
    });
    if (!rater || !ATTENDED.includes(rater.attendanceStatus)) {
      throw new ForbiddenException('Only players who attended can rate');
    }

    const created: string[] = [];
    for (const entry of dto.ratings) {
      if (entry.ratedPlayerId === raterId) {
        throw new BadRequestException('You cannot rate yourself');
      }
      const rated = await this.prisma.matchParticipant.findUnique({
        where: { matchId_playerId: { matchId, playerId: entry.ratedPlayerId } },
      });
      if (!rated || !ATTENDED.includes(rated.attendanceStatus)) {
        throw new BadRequestException(`Player ${entry.ratedPlayerId} did not attend this match`);
      }
      try {
        await this.prisma.playerMatchRating.create({
          data: {
            matchId,
            raterPlayerId: raterId,
            ratedPlayerId: entry.ratedPlayerId,
            skillScore: entry.skillScore,
            teamworkScore: entry.teamworkScore,
            sportsmanshipScore: entry.sportsmanshipScore,
            wouldPlayAgain: entry.wouldPlayAgain,
            comment: entry.comment,
          },
        });
        created.push(entry.ratedPlayerId);
      } catch (error) {
        if ((error as Prisma.PrismaClientKnownRequestError).code === 'P2002') {
          throw new ConflictException(
            `You have already rated player ${entry.ratedPlayerId} for this match`,
          );
        }
        throw error;
      }
    }
    await this.outbox.writeNow({
      eventType: 'RatingSubmitted',
      aggregateType: 'Match',
      aggregateId: matchId,
      payload: { matchId, raterId, ratedPlayerIds: created },
    });
    return { submitted: created.length };
  }

  /**
   * Verified-rating update on score lock (spec §16):
   * new = old + K × (observed − expected), observed blends trimmed peer
   * feedback with the team result.
   */
  async applyRatingUpdates(matchId: string): Promise<void> {
    const [score, participants, allRatings] = await Promise.all([
      this.prisma.matchScore.findUnique({ where: { matchId } }),
      this.prisma.matchParticipant.findMany({
        where: { matchId, attendanceStatus: { in: ATTENDED } },
        include: { player: { include: { profile: true } } },
      }),
      this.prisma.playerMatchRating.findMany({ where: { matchId } }),
    ]);
    if (!score || score.status !== ScoreStatus.LOCKED) {
      return;
    }

    for (const participant of participants) {
      const profile = participant.player.profile;
      if (!profile) {
        continue;
      }
      const old = profile.verifiedRating ?? 3.0;

      const result =
        participant.assignedTeam === 'A'
          ? score.teamAScore > score.teamBScore
            ? 'WIN'
            : score.teamAScore < score.teamBScore
              ? 'LOSS'
              : 'DRAW'
          : participant.assignedTeam === 'B'
            ? score.teamBScore > score.teamAScore
              ? 'WIN'
              : score.teamBScore < score.teamAScore
                ? 'LOSS'
                : 'DRAW'
            : 'DRAW'; // unassigned team → neutral result

      const peerScores = allRatings
        .filter((r) => r.ratedPlayerId === participant.playerId)
        .map((r) => r.skillScore);
      let observed: number;
      if (peerScores.length === 0) {
        // No feedback: small drift from the result only
        observed = old + RESULT_DELTA[result] * 0.5;
      } else {
        // Outlier resistance: trim min & max when there are enough samples
        const trimmed =
          peerScores.length >= 5
            ? [...peerScores].sort((a, b) => a - b).slice(1, -1)
            : peerScores;
        const mean = trimmed.reduce((a, b) => a + b, 0) / trimmed.length;
        const peerOnScale = 1 + (mean - 1) * 1.25; // 1–5 → 1.0–6.0
        observed = 0.7 * peerOnScale + 0.3 * (old + RESULT_DELTA[result]);
      }

      const k = K_FACTOR[profile.ratingConfidence];
      const updated = Math.max(1.0, Math.min(6.5, old + k * (observed - old)));

      // Confidence progression by matches with locked scores (spec §4)
      const confirmedMatches = await this.prisma.matchParticipant.count({
        where: {
          playerId: participant.playerId,
          attendanceStatus: { in: ATTENDED },
          match: { score: { status: ScoreStatus.LOCKED } },
        },
      });
      const confidence: RatingConfidence =
        confirmedMatches >= 10
          ? RatingConfidence.HIGH
          : confirmedMatches >= 3
            ? RatingConfidence.MEDIUM
            : RatingConfidence.LOW;

      await this.prisma.playerProfile.update({
        where: { userId: participant.playerId },
        data: {
          verifiedRating: Math.round(updated * 100) / 100,
          ratingConfidence: confidence,
          ratingStatus:
            confidence === RatingConfidence.LOW ? RatingStatus.PROVISIONAL : RatingStatus.VERIFIED,
        },
      });
    }
    this.logger.log(`Applied verified-rating updates for match ${matchId}`);
  }
}
