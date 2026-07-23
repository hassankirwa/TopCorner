import { Injectable } from '@nestjs/common';
import { FollowEntityType, Prisma } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { FriendshipsService } from './friendships.service';
import { FollowsService } from './follows.service';

const PAGE_SIZE = 30;

@Injectable()
export class FeedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly friendships: FriendshipsService,
    private readonly follows: FollowsService,
  ) {}

  /** Structured event + payload, never feed text (spec §20). */
  async write(item: {
    actorId?: string | null;
    eventType: string;
    entityType: string;
    entityId: string;
    payload: Prisma.InputJsonValue;
  }): Promise<void> {
    await this.prisma.activityFeedItem.create({
      data: {
        actorId: item.actorId ?? null,
        eventType: item.eventType,
        entityType: item.entityType,
        entityId: item.entityId,
        payload: item.payload,
      },
    });
  }

  /** Feed = activity by friends + followed players, and on followed teams/venues. */
  async forUser(userId: string, cursor?: string) {
    const [friendIds, followedPlayers, followedTeams, followedVenues] = await Promise.all([
      this.friendships.friendIdsOf(userId),
      this.follows.followedByType(userId, FollowEntityType.PLAYER),
      this.follows.followedByType(userId, FollowEntityType.TEAM),
      this.follows.followedByType(userId, FollowEntityType.VENUE),
    ]);
    const actorIds = [...new Set([...friendIds, ...followedPlayers])];

    const items = await this.prisma.activityFeedItem.findMany({
      where: {
        OR: [
          ...(actorIds.length > 0 ? [{ actorId: { in: actorIds } }] : []),
          ...(followedTeams.length > 0
            ? [{ entityType: 'Team', entityId: { in: followedTeams } }]
            : []),
          ...(followedVenues.length > 0
            ? [{ entityType: 'Venue', entityId: { in: followedVenues } }]
            : []),
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: PAGE_SIZE + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    const hasMore = items.length > PAGE_SIZE;
    const page = hasMore ? items.slice(0, PAGE_SIZE) : items;

    // Attach actor display names for rendering
    const actorProfileIds = [...new Set(page.map((i) => i.actorId).filter((v): v is string => !!v))];
    const profiles = await this.prisma.playerProfile.findMany({
      where: { userId: { in: actorProfileIds } },
      select: { userId: true, displayName: true, avatarUrl: true },
    });
    const profileMap = new Map(profiles.map((p) => [p.userId, p]));

    return {
      items: page.map((i) => ({
        id: i.id,
        eventType: i.eventType,
        entityType: i.entityType,
        entityId: i.entityId,
        payload: i.payload,
        createdAt: i.createdAt,
        actor: i.actorId ? (profileMap.get(i.actorId) ?? { userId: i.actorId }) : null,
      })),
      nextCursor: hasMore ? page[page.length - 1].id : null,
    };
  }
}
