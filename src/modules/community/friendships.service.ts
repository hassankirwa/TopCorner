import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FriendshipStatus } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OutboxService } from '../../infra/outbox/outbox.service';

@Injectable()
export class FriendshipsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
  ) {}

  async request(requesterId: string, addresseeId: string) {
    if (requesterId === addresseeId) {
      throw new BadRequestException('You cannot befriend yourself');
    }
    const addressee = await this.prisma.user.findUnique({ where: { id: addresseeId } });
    if (!addressee) {
      throw new NotFoundException('Player not found');
    }
    const existing = await this.prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId, addresseeId },
          { requesterId: addresseeId, addresseeId: requesterId },
        ],
      },
    });
    if (existing) {
      if (existing.status === FriendshipStatus.ACCEPTED) {
        throw new ConflictException('You are already friends');
      }
      if (existing.status === FriendshipStatus.PENDING) {
        throw new ConflictException('A friend request is already pending');
      }
      if (existing.status === FriendshipStatus.BLOCKED) {
        throw new ForbiddenException('Cannot send a friend request to this player');
      }
      // DECLINED: allow a fresh request by reviving the row
      return this.prisma.friendship.update({
        where: { id: existing.id },
        data: { requesterId, addresseeId, status: FriendshipStatus.PENDING },
      });
    }
    return this.prisma.friendship.create({ data: { requesterId, addresseeId } });
  }

  async respond(userId: string, requestId: string, accept: boolean) {
    const request = await this.prisma.friendship.findUnique({ where: { id: requestId } });
    if (!request || request.status !== FriendshipStatus.PENDING) {
      throw new NotFoundException('Friend request not found');
    }
    if (request.addresseeId !== userId) {
      throw new ForbiddenException('This request is not addressed to you');
    }
    const updated = await this.prisma.friendship.update({
      where: { id: requestId },
      data: { status: accept ? FriendshipStatus.ACCEPTED : FriendshipStatus.DECLINED },
    });
    if (accept) {
      await this.outbox.writeNow({
        eventType: 'FriendshipAccepted',
        aggregateType: 'Friendship',
        aggregateId: requestId,
        payload: { requesterId: request.requesterId, addresseeId: request.addresseeId },
      });
    }
    return updated;
  }

  async unfriend(userId: string, otherId: string) {
    const deleted = await this.prisma.friendship.deleteMany({
      where: {
        status: FriendshipStatus.ACCEPTED,
        OR: [
          { requesterId: userId, addresseeId: otherId },
          { requesterId: otherId, addresseeId: userId },
        ],
      },
    });
    if (deleted.count === 0) {
      throw new NotFoundException('You are not friends with this player');
    }
    return { unfriended: true };
  }

  async listFriends(userId: string) {
    const friendships = await this.prisma.friendship.findMany({
      where: {
        status: FriendshipStatus.ACCEPTED,
        OR: [{ requesterId: userId }, { addresseeId: userId }],
      },
    });
    const ids = friendships.map((f) => (f.requesterId === userId ? f.addresseeId : f.requesterId));
    const profiles = await this.prisma.playerProfile.findMany({
      where: { userId: { in: ids } },
      select: {
        userId: true,
        displayName: true,
        avatarUrl: true,
        city: true,
        primaryPositionGroup: true,
        verifiedRating: true,
      },
    });
    return profiles;
  }

  listIncomingRequests(userId: string) {
    return this.prisma.friendship.findMany({
      where: { addresseeId: userId, status: FriendshipStatus.PENDING },
      include: {
        requester: {
          select: { profile: { select: { displayName: true, avatarUrl: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async areFriends(a: string, b: string): Promise<boolean> {
    const friendship = await this.prisma.friendship.findFirst({
      where: {
        status: FriendshipStatus.ACCEPTED,
        OR: [
          { requesterId: a, addresseeId: b },
          { requesterId: b, addresseeId: a },
        ],
      },
      select: { id: true },
    });
    return friendship !== null;
  }

  async friendIdsOf(userId: string): Promise<string[]> {
    const friendships = await this.prisma.friendship.findMany({
      where: {
        status: FriendshipStatus.ACCEPTED,
        OR: [{ requesterId: userId }, { addresseeId: userId }],
      },
      select: { requesterId: true, addresseeId: true },
    });
    return friendships.map((f) => (f.requesterId === userId ? f.addresseeId : f.requesterId));
  }
}
