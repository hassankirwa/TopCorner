import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async add(actorId: string, venueId: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    const existing = await this.prisma.venueStaff.findUnique({
      where: { venueId_userId: { venueId, userId } },
    });
    if (existing) {
      throw new ConflictException('User is already staff at this venue');
    }
    const staff = await this.prisma.venueStaff.create({
      data: { venueId, userId, addedById: actorId },
    });
    if (!user.roles.includes(Role.VENUE_STAFF)) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { roles: [...user.roles, Role.VENUE_STAFF] },
      });
    }
    await this.audit.log({
      actorId,
      action: 'venue.add_staff',
      entityType: 'Venue',
      entityId: venueId,
      after: { userId },
    });
    return staff;
  }

  async remove(actorId: string, venueId: string, userId: string) {
    const deleted = await this.prisma.venueStaff.deleteMany({ where: { venueId, userId } });
    if (deleted.count === 0) {
      throw new NotFoundException('User is not staff at this venue');
    }
    await this.audit.log({
      actorId,
      action: 'venue.remove_staff',
      entityType: 'Venue',
      entityId: venueId,
      after: { userId },
    });
    return { removed: true };
  }

  list(venueId: string) {
    return this.prisma.venueStaff.findMany({
      where: { venueId },
      include: {
        user: { select: { id: true, profile: { select: { displayName: true, avatarUrl: true } } } },
      },
    });
  }

  /** Used by check-in: is this user assigned staff at this venue? */
  async isStaffAt(venueId: string, userId: string): Promise<boolean> {
    const row = await this.prisma.venueStaff.findUnique({
      where: { venueId_userId: { venueId, userId } },
      select: { id: true },
    });
    return row !== null;
  }
}
