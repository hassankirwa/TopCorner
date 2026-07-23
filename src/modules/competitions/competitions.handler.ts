import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationType, TeamMemberStatus } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { FixturesService } from './fixtures.service';

interface OutboxPayload<T> {
  payload: T;
}

@Injectable()
export class CompetitionsHandler {
  private readonly logger = new Logger(CompetitionsHandler.name);

  constructor(
    private readonly fixtures: FixturesService,
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /** A competition fixture's score locked → maybe advance the bracket / close the league. */
  @OnEvent('ScoreConfirmed')
  async onScoreConfirmed(event: OutboxPayload<{ matchId: string }>): Promise<void> {
    try {
      await this.fixtures.onFixtureScoreLocked(event.payload.matchId);
    } catch (error) {
      this.logger.error(
        `Failed to advance competition for match ${event.payload.matchId}`,
        error as Error,
      );
    }
  }

  /** Notify team members when fixtures are generated (FIXTURE_SCHEDULED). */
  @OnEvent('FixturesGenerated')
  async onFixturesGenerated(
    event: OutboxPayload<{ competitionId: string }>,
  ): Promise<void> {
    const matches = await this.prisma.match.findMany({
      where: { competitionId: event.payload.competitionId },
      select: { id: true, name: true, startAt: true, homeTeamId: true, awayTeamId: true },
    });
    for (const match of matches) {
      const teamIds = [match.homeTeamId, match.awayTeamId].filter((v): v is string => !!v);
      const members = await this.prisma.teamMember.findMany({
        where: { teamId: { in: teamIds }, status: TeamMemberStatus.ACTIVE },
        select: { playerId: true },
      });
      for (const member of members) {
        await this.notifications.notify({
          userId: member.playerId,
          type: NotificationType.FIXTURE_SCHEDULED,
          title: 'Fixture scheduled',
          body: `${match.name} — ${match.startAt.toDateString()}`,
          data: { matchId: match.id },
          dedupKey: `fixture:${match.id}`,
        });
      }
    }
  }

  /** Champion decided → tell the winning squad. */
  @OnEvent('CompetitionCompleted')
  async onCompetitionCompleted(
    event: OutboxPayload<{ competitionId: string; championTeamId: string }>,
  ): Promise<void> {
    if (!event.payload.championTeamId) {
      return;
    }
    const competition = await this.prisma.competition.findUnique({
      where: { id: event.payload.competitionId },
      select: { name: true },
    });
    const members = await this.prisma.teamMember.findMany({
      where: { teamId: event.payload.championTeamId, status: TeamMemberStatus.ACTIVE },
      select: { playerId: true },
    });
    for (const member of members) {
      await this.notifications.notify({
        userId: member.playerId,
        type: NotificationType.ACHIEVEMENT_UNLOCKED,
        title: 'Champions!',
        body: `Your team won ${competition?.name ?? 'the competition'}!`,
        data: { competitionId: event.payload.competitionId },
        dedupKey: `champion:${event.payload.competitionId}:${member.playerId}`,
      });
    }
  }
}
