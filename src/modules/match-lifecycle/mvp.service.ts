import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AttendanceStatus, MatchStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OutboxService } from '../../infra/outbox/outbox.service';

const ATTENDED: AttendanceStatus[] = [AttendanceStatus.PRESENT, AttendanceStatus.LATE];

@Injectable()
export class MvpService {
  private readonly logger = new Logger(MvpService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
  ) {}

  /** Voting rules per spec §18: attended voters, no self-vote, one vote each. */
  async vote(voterId: string, matchId: string, nomineeId: string) {
    if (voterId === nomineeId) {
      throw new BadRequestException('You cannot vote for yourself');
    }
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new NotFoundException('Match not found');
    }
    if (match.status !== MatchStatus.COMPLETED && match.status !== MatchStatus.WALKOVER) {
      throw new BadRequestException('MVP voting opens after the match is completed');
    }
    if (match.mvpPlayerIds.length > 0) {
      throw new BadRequestException('MVP voting has closed for this match');
    }
    const [voter, nominee] = await Promise.all([
      this.prisma.matchParticipant.findUnique({
        where: { matchId_playerId: { matchId, playerId: voterId } },
      }),
      this.prisma.matchParticipant.findUnique({
        where: { matchId_playerId: { matchId, playerId: nomineeId } },
      }),
    ]);
    if (!voter || !ATTENDED.includes(voter.attendanceStatus)) {
      throw new ForbiddenException('Only players who attended can vote');
    }
    if (!nominee || !ATTENDED.includes(nominee.attendanceStatus)) {
      throw new BadRequestException('The nominee did not attend this match');
    }
    try {
      await this.prisma.matchMvpVote.create({
        data: { matchId, voterPlayerId: voterId, nomineePlayerId: nomineeId },
      });
    } catch (error) {
      if ((error as Prisma.PrismaClientKnownRequestError).code === 'P2002') {
        throw new ConflictException('You have already voted in this match');
      }
      throw error;
    }
    return { voted: true };
  }

  /** Winner determined when the voting window closes; ties share the MVP (spec §18). */
  async tally(matchId: string): Promise<string[]> {
    const votes = await this.prisma.matchMvpVote.groupBy({
      by: ['nomineePlayerId'],
      where: { matchId },
      _count: { nomineePlayerId: true },
      orderBy: { _count: { nomineePlayerId: 'desc' } },
    });
    if (votes.length === 0) {
      return [];
    }
    const top = votes[0]._count.nomineePlayerId;
    const winners = votes
      .filter((v) => v._count.nomineePlayerId === top)
      .map((v) => v.nomineePlayerId);

    await this.prisma.match.update({
      where: { id: matchId },
      data: { mvpPlayerIds: winners },
    });
    for (const winner of winners) {
      await this.outbox.writeNow({
        eventType: 'AchievementUnlocked',
        aggregateType: 'Player',
        aggregateId: winner,
        payload: { playerId: winner, achievement: 'MVP', matchId, shared: winners.length > 1 },
      });
    }
    this.logger.log(`MVP for match ${matchId}: ${winners.join(', ')} (${top} votes)`);
    return winners;
  }

  async results(matchId: string) {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { mvpPlayerIds: true, status: true },
    });
    if (!match) {
      throw new NotFoundException('Match not found');
    }
    if (match.mvpPlayerIds.length === 0) {
      return { closed: false, winners: [] };
    }
    const winners = await this.prisma.playerProfile.findMany({
      where: { userId: { in: match.mvpPlayerIds } },
      select: { userId: true, displayName: true, avatarUrl: true },
    });
    const counts = await this.prisma.matchMvpVote.groupBy({
      by: ['nomineePlayerId'],
      where: { matchId },
      _count: { nomineePlayerId: true },
    });
    return {
      closed: true,
      shared: winners.length > 1,
      winners,
      votes: counts.map((c) => ({ playerId: c.nomineePlayerId, count: c._count.nomineePlayerId })),
    };
  }
}
