import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { JoinStatus, MatchStatus, TeamAssignmentMode } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OutboxService } from '../../infra/outbox/outbox.service';
import { AuditService } from '../audit/audit.service';
import { BalancedTeams, BalancePlayer, balanceTeams } from './balance-algorithm';

@Injectable()
export class TeamBalancingService {
  private readonly logger = new Logger(TeamBalancingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  /** Preview (spec §12 output shape) without persisting anything. */
  async preview(matchId: string): Promise<BalancedTeams> {
    const players = await this.loadPlayers(matchId);
    if (players.length < 2) {
      throw new BadRequestException('Not enough approved players to balance');
    }
    return balanceTeams(players);
  }

  /** Organizer applies the balanced assignment (participant.assignedTeam). */
  async rebalance(organizerId: string, matchId: string): Promise<BalancedTeams> {
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new NotFoundException('Match not found');
    }
    if (match.organizerId !== organizerId) {
      throw new ForbiddenException('Only the organizer can rebalance teams');
    }
    if (match.status === MatchStatus.COMPLETED || match.status === MatchStatus.CANCELLED) {
      throw new BadRequestException(`Match is ${match.status}`);
    }
    const result = await this.apply(matchId);
    await this.audit.log({
      actorId: organizerId,
      action: 'match.rebalance',
      entityType: 'Match',
      entityId: matchId,
      after: { difference: result.difference, balanceStatus: result.balanceStatus },
    });
    return result;
  }

  /** Auto-rebalance whenever confirmed participants change (spec §12 rules). */
  @OnEvent('PlayerJoinedMatch')
  @OnEvent('PlayerLeftMatch')
  async onParticipantsChanged(event: { payload: { matchId: string } }): Promise<void> {
    const match = await this.prisma.match.findUnique({
      where: { id: event.payload.matchId },
      select: { teamAssignmentMode: true, status: true },
    });
    if (
      match?.teamAssignmentMode === TeamAssignmentMode.AUTO_BALANCE &&
      match.status !== MatchStatus.COMPLETED &&
      match.status !== MatchStatus.CANCELLED
    ) {
      try {
        await this.apply(event.payload.matchId);
      } catch (error) {
        this.logger.warn(`Auto-rebalance skipped for ${event.payload.matchId}: ${(error as Error).message}`);
      }
    }
  }

  private async apply(matchId: string): Promise<BalancedTeams> {
    const players = await this.loadPlayers(matchId);
    if (players.length < 2) {
      throw new BadRequestException('Not enough approved players to balance');
    }
    const result = balanceTeams(players);

    await this.prisma.$transaction(async (tx) => {
      for (const team of result.teams) {
        for (const p of team.players) {
          await tx.matchParticipant.updateMany({
            where: { matchId, playerId: p.playerId },
            data: { assignedTeam: team.team },
          });
        }
      }
      await this.outbox.write(tx, {
        eventType: 'TeamsBalanced',
        aggregateType: 'Match',
        aggregateId: matchId,
        payload: {
          matchId,
          difference: result.difference,
          balanceStatus: result.balanceStatus,
          teamA: result.teams[0].players.map((p) => p.playerId),
          teamB: result.teams[1].players.map((p) => p.playerId),
        },
      });
    });
    return result;
  }

  private async loadPlayers(matchId: string): Promise<BalancePlayer[]> {
    const participants = await this.prisma.matchParticipant.findMany({
      where: { matchId, joinStatus: JoinStatus.APPROVED },
      include: {
        player: {
          select: {
            profile: {
              select: {
                displayName: true,
                verifiedRating: true,
                ratingConfidence: true,
                primaryPositionGroup: true,
              },
            },
            reliabilityStat: { select: { reliabilityScore: true } },
          },
        },
      },
    });
    return participants.map((p) => ({
      playerId: p.playerId,
      displayName: p.player.profile?.displayName ?? 'Player',
      rating: p.player.profile?.verifiedRating ?? null,
      confidence: p.player.profile?.ratingConfidence ?? 'LOW',
      position: p.assignedPositionGroup ?? p.player.profile?.primaryPositionGroup ?? null,
      reliabilityScore: p.player.reliabilityStat?.reliabilityScore ?? 100,
    }));
  }
}
