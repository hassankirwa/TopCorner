import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationType, ScoreStatus } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { FeedService } from './feed.service';
import { FriendshipsService } from './friendships.service';

interface OutboxPayload<T> {
  eventType: string;
  aggregateId: string;
  payload: T;
}

/** Turns domain events into structured activity-feed items (spec §20). */
@Injectable()
export class FeedEventsHandler {
  constructor(
    private readonly feed: FeedService,
    private readonly prisma: PrismaService,
    private readonly friendships: FriendshipsService,
    private readonly notifications: NotificationsService,
  ) {}

  @OnEvent('PlayerJoinedMatch')
  async onPlayerJoined(event: OutboxPayload<{ matchId: string; playerId: string }>) {
    const match = await this.prisma.match.findUnique({
      where: { id: event.payload.matchId },
      select: { name: true, startAt: true, visibility: true },
    });
    if (!match || match.visibility !== 'PUBLIC') {
      return; // private activity stays out of the feed
    }
    await this.feed.write({
      actorId: event.payload.playerId,
      eventType: 'MATCH_JOINED',
      entityType: 'Match',
      entityId: event.payload.matchId,
      payload: { matchName: match.name, startAt: match.startAt.toISOString() },
    });

    // FRIEND_JOINED_MATCH notifications (spec §23)
    const friendIds = await this.friendships.friendIdsOf(event.payload.playerId);
    if (friendIds.length === 0) {
      return;
    }
    const joiner = await this.prisma.playerProfile.findUnique({
      where: { userId: event.payload.playerId },
      select: { displayName: true },
    });
    for (const friendId of friendIds) {
      await this.notifications.notify({
        userId: friendId,
        type: NotificationType.FRIEND_JOINED_MATCH,
        title: 'A friend joined a match',
        body: `${joiner?.displayName ?? 'Your friend'} joined ${match.name} — want to play too?`,
        data: { matchId: event.payload.matchId, friendId: event.payload.playerId },
        dedupKey: `friend-joined:${event.payload.matchId}:${event.payload.playerId}`,
      });
    }
  }

  @OnEvent('MatchCompleted')
  async onMatchCompleted(event: OutboxPayload<{ matchId: string; organizerId: string }>) {
    const match = await this.prisma.match.findUnique({
      where: { id: event.payload.matchId },
      select: { name: true, visibility: true },
    });
    if (!match || match.visibility !== 'PUBLIC') {
      return;
    }
    await this.feed.write({
      actorId: event.payload.organizerId,
      eventType: 'MATCH_COMPLETED',
      entityType: 'Match',
      entityId: event.payload.matchId,
      payload: { matchName: match.name },
    });
  }

  @OnEvent('AchievementUnlocked')
  async onAchievement(
    event: OutboxPayload<{ playerId: string; achievement: string; matchId: string }>,
  ) {
    await this.feed.write({
      actorId: event.payload.playerId,
      eventType: 'ACHIEVEMENT_UNLOCKED',
      entityType: 'Match',
      entityId: event.payload.matchId,
      payload: { achievement: event.payload.achievement },
    });
  }

  @OnEvent('ScoreConfirmed')
  async onScoreConfirmed(event: OutboxPayload<{ matchId: string }>) {
    const match = await this.prisma.match.findUnique({
      where: { id: event.payload.matchId },
      include: { score: true, homeTeam: true, awayTeam: true },
    });
    if (!match?.score || match.score.status !== ScoreStatus.LOCKED) {
      return;
    }
    // Team-vs-team results land on the winning team's feed (spec §20 "Team won")
    if (match.homeTeamId && match.awayTeamId && match.score.teamAScore !== match.score.teamBScore) {
      const winnerTeamId =
        match.score.teamAScore > match.score.teamBScore ? match.homeTeamId : match.awayTeamId;
      await this.feed.write({
        eventType: 'TEAM_WON',
        entityType: 'Team',
        entityId: winnerTeamId,
        payload: {
          matchId: match.id,
          matchName: match.name,
          score: `${match.score.teamAScore}-${match.score.teamBScore}`,
          opponentTeamId:
            winnerTeamId === match.homeTeamId ? match.awayTeamId : match.homeTeamId,
        },
      });
    }
  }

  @OnEvent('TeamCreated')
  async onTeamCreated(event: OutboxPayload<{ teamId: string; ownerId: string; name: string }>) {
    await this.feed.write({
      actorId: event.payload.ownerId,
      eventType: 'TEAM_CREATED',
      entityType: 'Team',
      entityId: event.payload.teamId,
      payload: { name: event.payload.name },
    });
  }

  @OnEvent('CompetitionPublished')
  async onCompetitionPublished(
    event: OutboxPayload<{ competitionId: string; organizerId: string; name: string; type: string }>,
  ) {
    await this.feed.write({
      actorId: event.payload.organizerId,
      eventType: 'COMPETITION_OPENED',
      entityType: 'Competition',
      entityId: event.payload.competitionId,
      payload: { name: event.payload.name, type: event.payload.type },
    });
  }
}
