import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Competition,
  CompetitionStatus,
  CompetitionTeamStatus,
  PositionGroup,
  Prisma,
  Role,
  TeamMemberStatus,
} from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OutboxService } from '../../infra/outbox/outbox.service';
import { AuditService } from '../audit/audit.service';
import { TeamsService } from '../teams/teams.service';
import { paginated } from '../../common/dto/pagination.dto';
import {
  CompetitionRulesDto,
  CreateCompetitionDto,
  ListCompetitionsDto,
  RegisterTeamDto,
  UpdateCompetitionDto,
} from './dto/competition.dto';

const ADVANCED_RATING_THRESHOLD = 4.5;

@Injectable()
export class CompetitionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly teams: TeamsService,
  ) {}

  async create(organizerId: string, dto: CreateCompetitionDto) {
    if (dto.registrationCloseAt && dto.registrationCloseAt > dto.startAt) {
      throw new BadRequestException('Registration must close before the competition starts');
    }
    const { rules, ...rest } = dto;
    return this.prisma.competition.create({
      data: { ...rest, organizerId, rulesJson: (rules ?? {}) as Prisma.InputJsonValue },
    });
  }

  async update(actorId: string, competitionId: string, dto: UpdateCompetitionDto) {
    const competition = await this.getOwned(actorId, competitionId);
    if (competition.status === CompetitionStatus.COMPLETED) {
      throw new BadRequestException('Competition is completed');
    }
    const { rules, ...rest } = dto;
    return this.prisma.competition.update({
      where: { id: competitionId },
      data: {
        ...rest,
        ...(rules ? { rulesJson: rules as Prisma.InputJsonValue } : {}),
      },
    });
  }

  async publish(actorId: string, competitionId: string) {
    const competition = await this.getOwned(actorId, competitionId);
    if (competition.status !== CompetitionStatus.DRAFT) {
      throw new BadRequestException(`Competition is ${competition.status}`);
    }
    const updated = await this.prisma.competition.update({
      where: { id: competitionId },
      data: { status: CompetitionStatus.REGISTRATION },
    });
    await this.outbox.writeNow({
      eventType: 'CompetitionPublished',
      aggregateType: 'Competition',
      aggregateId: competitionId,
      payload: {
        competitionId,
        organizerId: actorId,
        name: competition.name,
        type: competition.type,
      },
    });
    return updated;
  }

  async list(dto: ListCompetitionsDto) {
    const where: Prisma.CompetitionWhereInput = {
      status: dto.status ?? { not: CompetitionStatus.DRAFT },
      ...(dto.type ? { type: dto.type } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.competition.findMany({
        where,
        include: {
          _count: { select: { teams: { where: { status: CompetitionTeamStatus.APPROVED } } } },
        },
        orderBy: { startAt: 'asc' },
        skip: dto.skip,
        take: dto.pageSize,
      }),
      this.prisma.competition.count({ where }),
    ]);
    return paginated(
      items.map(({ _count, ...c }) => ({ ...c, approvedTeamCount: _count.teams })),
      total,
      dto,
    );
  }

  async getById(competitionId: string) {
    const competition = await this.prisma.competition.findUnique({
      where: { id: competitionId },
      include: {
        teams: {
          include: { team: { select: { id: true, name: true, logoUrl: true, city: true } } },
          orderBy: { registeredAt: 'asc' },
        },
        organizer: { select: { id: true, profile: { select: { displayName: true } } } },
      },
    });
    if (!competition) {
      throw new NotFoundException('Competition not found');
    }
    return competition;
  }

  /** Team registration with rulesJson validation (spec §22 competition rules). */
  async register(actorId: string, competitionId: string, dto: RegisterTeamDto) {
    const competition = await this.getById(competitionId);
    if (competition.status !== CompetitionStatus.REGISTRATION) {
      throw new BadRequestException('Registration is not open');
    }
    const now = new Date();
    if (competition.registrationOpenAt && now < competition.registrationOpenAt) {
      throw new BadRequestException('Registration has not opened yet');
    }
    if (competition.registrationCloseAt && now > competition.registrationCloseAt) {
      throw new BadRequestException('Registration has closed');
    }
    await this.teams.assertManager(dto.teamId, actorId);

    const approvedCount = competition.teams.filter(
      (t) => t.status === CompetitionTeamStatus.APPROVED || t.status === CompetitionTeamStatus.PENDING,
    ).length;
    if (approvedCount >= competition.maxTeams) {
      throw new BadRequestException('Competition is full');
    }

    await this.validateSquad(dto.teamId, (competition.rulesJson ?? {}) as CompetitionRulesDto);

    const existing = await this.prisma.competitionTeam.findUnique({
      where: { competitionId_teamId: { competitionId, teamId: dto.teamId } },
    });
    if (existing && existing.status !== CompetitionTeamStatus.WITHDRAWN && existing.status !== CompetitionTeamStatus.REJECTED) {
      throw new BadRequestException('Team is already registered');
    }
    return existing
      ? this.prisma.competitionTeam.update({
          where: { id: existing.id },
          data: { status: CompetitionTeamStatus.PENDING, registeredAt: new Date() },
        })
      : this.prisma.competitionTeam.create({
          data: { competitionId, teamId: dto.teamId },
        });
  }

  async decideRegistration(actorId: string, competitionId: string, teamId: string, approve: boolean) {
    await this.getOwned(actorId, competitionId);
    const registration = await this.prisma.competitionTeam.findUnique({
      where: { competitionId_teamId: { competitionId, teamId } },
    });
    if (!registration || registration.status !== CompetitionTeamStatus.PENDING) {
      throw new BadRequestException('No pending registration for this team');
    }
    const updated = await this.prisma.competitionTeam.update({
      where: { id: registration.id },
      data: { status: approve ? CompetitionTeamStatus.APPROVED : CompetitionTeamStatus.REJECTED },
    });
    await this.audit.log({
      actorId,
      action: approve ? 'competition.approve_team' : 'competition.reject_team',
      entityType: 'Competition',
      entityId: competitionId,
      after: { teamId },
    });
    return updated;
  }

  async getOwned(actorId: string, competitionId: string): Promise<Competition> {
    const competition = await this.prisma.competition.findUnique({ where: { id: competitionId } });
    if (!competition) {
      throw new NotFoundException('Competition not found');
    }
    const actor = await this.prisma.user.findUniqueOrThrow({
      where: { id: actorId },
      select: { roles: true },
    });
    if (competition.organizerId !== actorId && !actor.roles.includes(Role.PLATFORM_ADMIN)) {
      throw new ForbiddenException('Only the competition organizer can do this');
    }
    return competition;
  }

  private async validateSquad(teamId: string, rules: CompetitionRulesDto): Promise<void> {
    const members = await this.prisma.teamMember.findMany({
      where: { teamId, status: TeamMemberStatus.ACTIVE },
      include: {
        player: {
          select: {
            profile: { select: { primaryPositionGroup: true, verifiedRating: true } },
          },
        },
      },
    });
    const squadSize = members.length;
    if (rules.minSquadSize && squadSize < rules.minSquadSize) {
      throw new BadRequestException(
        `Squad has ${squadSize} active players — minimum is ${rules.minSquadSize}`,
      );
    }
    if (rules.maxSquadSize && squadSize > rules.maxSquadSize) {
      throw new BadRequestException(
        `Squad has ${squadSize} active players — maximum is ${rules.maxSquadSize}`,
      );
    }
    if (rules.requiredGoalkeeper) {
      const hasGk = members.some(
        (m) => m.player.profile?.primaryPositionGroup === PositionGroup.GK,
      );
      if (!hasGk) {
        throw new BadRequestException('This competition requires a goalkeeper in the squad');
      }
    }
    if (rules.maxAdvancedPlayers !== undefined) {
      const advanced = members.filter(
        (m) => (m.player.profile?.verifiedRating ?? 0) >= ADVANCED_RATING_THRESHOLD,
      ).length;
      if (advanced > rules.maxAdvancedPlayers) {
        throw new BadRequestException(
          `Squad has ${advanced} advanced-rated players — maximum is ${rules.maxAdvancedPlayers}`,
        );
      }
    }
  }
}
