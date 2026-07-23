import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  NotificationType,
  Prisma,
  TeamMemberStatus,
  TeamRole,
} from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OutboxService } from '../../infra/outbox/outbox.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { paginated } from '../../common/dto/pagination.dto';
import {
  CreateTeamDto,
  InviteMemberDto,
  ListTeamsDto,
  UpdateMemberDto,
  UpdateTeamDto,
} from './dto/team.dto';

const MANAGER_ROLES: TeamRole[] = [TeamRole.OWNER, TeamRole.MANAGER];

@Injectable()
export class TeamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(ownerId: string, dto: CreateTeamDto) {
    const team = await this.prisma.team.create({
      data: {
        ...dto,
        ownerId,
        members: {
          create: {
            playerId: ownerId,
            role: TeamRole.OWNER,
            status: TeamMemberStatus.ACTIVE,
            joinedAt: new Date(),
          },
        },
      },
      include: { members: true },
    });
    await this.outbox.writeNow({
      eventType: 'TeamCreated',
      aggregateType: 'Team',
      aggregateId: team.id,
      payload: { teamId: team.id, ownerId, name: team.name },
    });
    return team;
  }

  async update(actorId: string, teamId: string, dto: UpdateTeamDto) {
    await this.assertManager(teamId, actorId);
    return this.prisma.team.update({ where: { id: teamId }, data: dto });
  }

  async list(dto: ListTeamsDto) {
    const where: Prisma.TeamWhereInput = {
      visibility: 'PUBLIC',
      ...(dto.city ? { city: { equals: dto.city, mode: 'insensitive' } } : {}),
      ...(dto.q ? { name: { contains: dto.q, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.team.findMany({
        where,
        include: {
          _count: { select: { members: { where: { status: TeamMemberStatus.ACTIVE } } } },
        },
        orderBy: { createdAt: 'desc' },
        skip: dto.skip,
        take: dto.pageSize,
      }),
      this.prisma.team.count({ where }),
    ]);
    return paginated(
      items.map(({ _count, ...t }) => ({ ...t, memberCount: _count.members })),
      total,
      dto,
    );
  }

  async getById(teamId: string) {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      include: {
        members: {
          where: { status: { in: [TeamMemberStatus.ACTIVE, TeamMemberStatus.INVITED] } },
          include: {
            player: {
              select: {
                profile: {
                  select: {
                    displayName: true,
                    avatarUrl: true,
                    primaryPositionGroup: true,
                    verifiedRating: true,
                  },
                },
              },
            },
          },
          orderBy: { role: 'asc' },
        },
      },
    });
    if (!team) {
      throw new NotFoundException('Team not found');
    }
    return team;
  }

  // ── Membership

  async invite(actorId: string, teamId: string, dto: InviteMemberDto) {
    await this.assertManager(teamId, actorId);
    const player = await this.prisma.user.findUnique({ where: { id: dto.playerId } });
    if (!player) {
      throw new NotFoundException('Player not found');
    }
    const existing = await this.prisma.teamMember.findUnique({
      where: { teamId_playerId: { teamId, playerId: dto.playerId } },
    });
    if (existing && existing.status === TeamMemberStatus.ACTIVE) {
      throw new ConflictException('Player is already a member');
    }
    if (existing && existing.status === TeamMemberStatus.INVITED) {
      throw new ConflictException('Player is already invited');
    }

    const member = existing
      ? await this.prisma.teamMember.update({
          where: { id: existing.id },
          data: { status: TeamMemberStatus.INVITED, role: TeamRole.PLAYER },
        })
      : await this.prisma.teamMember.create({
          data: { teamId, playerId: dto.playerId },
        });

    const team = await this.prisma.team.findUniqueOrThrow({ where: { id: teamId } });
    await this.notifications.notify({
      userId: dto.playerId,
      type: NotificationType.TEAM_INVITE,
      title: 'Team invite',
      body: `You've been invited to join ${team.name}.`,
      data: { teamId },
      dedupKey: `team-invite:${teamId}:${dto.playerId}`,
    });
    return member;
  }

  async respondToInvite(playerId: string, teamId: string, accept: boolean) {
    const member = await this.prisma.teamMember.findUnique({
      where: { teamId_playerId: { teamId, playerId } },
    });
    if (!member || member.status !== TeamMemberStatus.INVITED) {
      throw new NotFoundException('No pending invite for this team');
    }
    if (!accept) {
      await this.prisma.teamMember.delete({ where: { id: member.id } });
      return { joined: false };
    }
    await this.prisma.teamMember.update({
      where: { id: member.id },
      data: { status: TeamMemberStatus.ACTIVE, joinedAt: new Date() },
    });
    return { joined: true };
  }

  async leave(playerId: string, teamId: string) {
    const member = await this.getActiveMember(teamId, playerId);
    if (member.role === TeamRole.OWNER) {
      throw new BadRequestException('The owner cannot leave — transfer ownership or delete the team');
    }
    await this.prisma.teamMember.update({
      where: { id: member.id },
      data: { status: TeamMemberStatus.LEFT },
    });
    return { left: true };
  }

  async removeMember(actorId: string, teamId: string, playerId: string) {
    await this.assertManager(teamId, actorId);
    const member = await this.getActiveMember(teamId, playerId);
    if (member.role === TeamRole.OWNER) {
      throw new BadRequestException('The owner cannot be removed');
    }
    await this.prisma.teamMember.update({
      where: { id: member.id },
      data: { status: TeamMemberStatus.REMOVED },
    });
    await this.audit.log({
      actorId,
      action: 'team.remove_member',
      entityType: 'Team',
      entityId: teamId,
      after: { playerId },
    });
    return { removed: true };
  }

  async updateMember(actorId: string, teamId: string, playerId: string, dto: UpdateMemberDto) {
    const actor = await this.assertManager(teamId, actorId);
    const member = await this.getActiveMember(teamId, playerId);

    if (dto.role !== undefined) {
      if (actor.role !== TeamRole.OWNER) {
        throw new ForbiddenException('Only the owner can change roles');
      }
      if (dto.role === TeamRole.OWNER) {
        throw new BadRequestException('Ownership transfer is not supported yet');
      }
      if (member.role === TeamRole.OWNER) {
        throw new BadRequestException("The owner's role cannot be changed");
      }
    }
    if (dto.shirtNumber !== undefined) {
      const taken = await this.prisma.teamMember.findFirst({
        where: {
          teamId,
          shirtNumber: dto.shirtNumber,
          status: TeamMemberStatus.ACTIVE,
          playerId: { not: playerId },
        },
      });
      if (taken) {
        throw new ConflictException(`Shirt number ${dto.shirtNumber} is taken`);
      }
    }
    return this.prisma.teamMember.update({
      where: { id: member.id },
      data: { ...(dto.role !== undefined ? { role: dto.role } : {}), ...(dto.shirtNumber !== undefined ? { shirtNumber: dto.shirtNumber } : {}) },
    });
  }

  // ── Helpers used by visibility gates and competitions

  async isActiveMember(teamId: string, playerId: string): Promise<boolean> {
    const member = await this.prisma.teamMember.findUnique({
      where: { teamId_playerId: { teamId, playerId } },
      select: { status: true },
    });
    return member?.status === TeamMemberStatus.ACTIVE;
  }

  async teamIdsOf(playerId: string): Promise<string[]> {
    const memberships = await this.prisma.teamMember.findMany({
      where: { playerId, status: TeamMemberStatus.ACTIVE },
      select: { teamId: true },
    });
    return memberships.map((m) => m.teamId);
  }

  /** All players sharing at least one ACTIVE team with the given player. */
  async teammateIdsOf(playerId: string): Promise<string[]> {
    const teamIds = await this.teamIdsOf(playerId);
    if (teamIds.length === 0) {
      return [];
    }
    const members = await this.prisma.teamMember.findMany({
      where: {
        teamId: { in: teamIds },
        status: TeamMemberStatus.ACTIVE,
        playerId: { not: playerId },
      },
      select: { playerId: true },
    });
    return [...new Set(members.map((m) => m.playerId))];
  }

  async shareTeam(a: string, b: string): Promise<boolean> {
    const [teamsA, teamsB] = await Promise.all([this.teamIdsOf(a), this.teamIdsOf(b)]);
    const setA = new Set(teamsA);
    return teamsB.some((t) => setA.has(t));
  }

  async assertManager(teamId: string, actorId: string) {
    const member = await this.prisma.teamMember.findUnique({
      where: { teamId_playerId: { teamId, playerId: actorId } },
    });
    if (!member || member.status !== TeamMemberStatus.ACTIVE || !MANAGER_ROLES.includes(member.role)) {
      throw new ForbiddenException('Only the team owner or a manager can do this');
    }
    return member;
  }

  private async getActiveMember(teamId: string, playerId: string) {
    const member = await this.prisma.teamMember.findUnique({
      where: { teamId_playerId: { teamId, playerId } },
    });
    if (!member || member.status !== TeamMemberStatus.ACTIVE) {
      throw new NotFoundException('Player is not an active member of this team');
    }
    return member;
  }
}
