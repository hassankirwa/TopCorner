import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { FollowEntityType } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';

@Injectable()
export class FollowsService {
  constructor(private readonly prisma: PrismaService) {}

  async follow(followerId: string, entityType: FollowEntityType, entityId: string) {
    if (entityType === FollowEntityType.PLAYER && entityId === followerId) {
      throw new BadRequestException('You cannot follow yourself');
    }
    await this.assertExists(entityType, entityId);
    await this.prisma.follow.upsert({
      where: {
        followerId_entityType_entityId: { followerId, entityType, entityId },
      },
      create: { followerId, entityType, entityId },
      update: {},
    });
    return { following: true };
  }

  async unfollow(followerId: string, entityType: FollowEntityType, entityId: string) {
    await this.prisma.follow.deleteMany({ where: { followerId, entityType, entityId } });
    return { following: false };
  }

  list(followerId: string) {
    return this.prisma.follow.findMany({
      where: { followerId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async followedByType(followerId: string, entityType: FollowEntityType): Promise<string[]> {
    const follows = await this.prisma.follow.findMany({
      where: { followerId, entityType },
      select: { entityId: true },
    });
    return follows.map((f) => f.entityId);
  }

  private async assertExists(entityType: FollowEntityType, entityId: string): Promise<void> {
    const found =
      entityType === FollowEntityType.PLAYER
        ? await this.prisma.user.findUnique({ where: { id: entityId }, select: { id: true } })
        : entityType === FollowEntityType.TEAM
          ? await this.prisma.team.findUnique({ where: { id: entityId }, select: { id: true } })
          : await this.prisma.venue.findUnique({ where: { id: entityId }, select: { id: true } });
    if (!found) {
      throw new NotFoundException(`${entityType} not found`);
    }
  }
}
