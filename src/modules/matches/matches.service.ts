import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import {
  Booking,
  BookingStatus,
  JoinStatus,
  Match,
  MatchStatus,
  MatchVisibility,
  Prisma,
} from '@prisma/client';
import { Queue } from 'bullmq';
import { JOBS, QUEUES } from '../../infra/bullmq/queues';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OutboxService } from '../../infra/outbox/outbox.service';
import { AuditService } from '../audit/audit.service';
import { FriendshipsService } from '../community/friendships.service';
import { TeamsService } from '../teams/teams.service';
import { paginated } from '../../common/dto/pagination.dto';
import { CreateMatchDto, ListMatchesDto, UpdateMatchDto } from './dto/match.dto';

const EDITABLE_STATUSES: MatchStatus[] = [
  MatchStatus.DRAFT,
  MatchStatus.PUBLISHED,
  MatchStatus.FILLING,
];

@Injectable()
export class MatchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly friendships: FriendshipsService,
    private readonly teams: TeamsService,
    private readonly config: ConfigService,
    @InjectQueue(QUEUES.MATCHES) private readonly queue: Queue,
  ) {}

  /** FRIENDS/TEAM visibility gates (spec §7), shared with the join pipeline. */
  async canViewNonPublicMatch(
    match: { visibility: MatchVisibility; organizerId: string },
    viewerId: string | undefined,
  ): Promise<boolean> {
    if (!viewerId) {
      return false;
    }
    if (match.organizerId === viewerId) {
      return true;
    }
    if (match.visibility === MatchVisibility.FRIENDS) {
      return this.friendships.areFriends(match.organizerId, viewerId);
    }
    if (match.visibility === MatchVisibility.TEAM) {
      return this.teams.shareTeam(match.organizerId, viewerId);
    }
    return false; // INVITE_ONLY: participants only (checked by caller)
  }

  async create(organizerId: string, dto: CreateMatchDto): Promise<Match> {
    if (dto.endAt <= dto.startAt) {
      throw new BadRequestException('endAt must be after startAt');
    }
    if (dto.startAt <= new Date()) {
      throw new BadRequestException('Match must start in the future');
    }
    if (dto.minRating && dto.maxRating && dto.minRating > dto.maxRating) {
      throw new BadRequestException('minRating cannot exceed maxRating');
    }

    let venueId = dto.venueId ?? null;
    let pitchId = dto.pitchId ?? null;
    let booking: Booking | null = null;
    if (dto.bookingId) {
      booking = await this.prisma.booking.findUnique({ where: { id: dto.bookingId } });
      if (!booking || booking.userId !== organizerId) {
        throw new BadRequestException('Booking not found or not yours');
      }
      if (booking.status !== BookingStatus.CONFIRMED && booking.status !== BookingStatus.HELD) {
        throw new BadRequestException('Booking must be held or confirmed to attach a match');
      }
      venueId = booking.venueId;
      pitchId = booking.pitchId;
    }

    // Split payment: the turf fee is divided equally among players; each share
    // goes to the venue owner. Booking confirms only when fully funded.
    const splitPayment = dto.splitPayment ?? false;
    let pricePerPlayer = new Prisma.Decimal(dto.pricePerPlayer ?? 0);
    if (splitPayment) {
      if (!booking) {
        throw new BadRequestException('splitPayment requires a linked booking');
      }
      if (booking.status !== BookingStatus.HELD) {
        throw new BadRequestException('splitPayment applies to unpaid (held) bookings');
      }
      pricePerPlayer = booking.total
        .div(dto.playerCapacity)
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_UP);
    }

    const requirements = dto.positionRequirements ?? [];
    const requiredTotal = requirements.reduce((sum, r) => sum + r.requiredCount, 0);
    if (requiredTotal > dto.playerCapacity) {
      throw new BadRequestException('Position requirements exceed player capacity');
    }

    if (splitPayment && booking) {
      // Extend the hold to the funding deadline; underfunded → auto-refund
      const hours = this.config.get<number>('SPLIT_FUNDING_DEADLINE_HOURS')!;
      const deadline = new Date(
        Math.min(
          dto.startAt.getTime(),
          Math.max(Date.now() + 30 * 60_000, dto.startAt.getTime() - hours * 3_600_000),
        ),
      );
      await this.prisma.booking.update({
        where: { id: booking.id },
        data: { holdExpiresAt: deadline, bookingType: 'MATCH' },
      });
      const created = await this.createMatchRow(
        organizerId, venueId, pitchId, dto, requirements, pricePerPlayer, true,
      );
      await this.queue.add(
        JOBS.FUNDING_DEADLINE,
        { matchId: created.id, bookingId: booking.id },
        {
          delay: Math.max(0, deadline.getTime() - Date.now()) + 5_000,
          jobId: `funding-${created.id}`,
          removeOnComplete: true,
        },
      );
      return created;
    }

    return this.createMatchRow(
      organizerId, venueId, pitchId, dto, requirements, pricePerPlayer, false,
    );
  }

  private createMatchRow(
    organizerId: string,
    venueId: string | null,
    pitchId: string | null,
    dto: CreateMatchDto,
    requirements: NonNullable<CreateMatchDto['positionRequirements']>,
    pricePerPlayer: Prisma.Decimal,
    splitBooking: boolean,
  ): Promise<Match> {
    return this.prisma.match.create({
      data: {
        organizerId,
        venueId,
        pitchId,
        bookingId: dto.bookingId,
        name: dto.name,
        description: dto.description,
        matchType: dto.matchType,
        format: dto.format,
        visibility: dto.visibility,
        skillMode: dto.skillMode,
        minRating: dto.minRating,
        maxRating: dto.maxRating,
        positionMode: dto.positionMode,
        teamAssignmentMode: dto.teamAssignmentMode,
        playerCapacity: dto.playerCapacity,
        substituteCapacity: dto.substituteCapacity ?? 0,
        minimumPlayers: dto.minimumPlayers ?? 0,
        pricePerPlayer,
        splitBooking,
        startAt: dto.startAt,
        endAt: dto.endAt,
        joinDeadline: dto.joinDeadline ?? dto.startAt,
        checkinOpenAt: new Date(dto.startAt.getTime() - 45 * 60_000),
        positionRequirements: {
          create: requirements.map((r) => ({
            positionGroup: r.positionGroup,
            requiredCount: r.requiredCount,
            strict: r.strict ?? false,
          })),
        },
      },
      include: { positionRequirements: true },
    });
  }

  async update(organizerId: string, matchId: string, dto: UpdateMatchDto): Promise<Match> {
    const match = await this.getOwned(organizerId, matchId);
    if (!EDITABLE_STATUSES.includes(match.status)) {
      throw new BadRequestException(`Match is ${match.status} and can no longer be edited`);
    }
    const { positionRequirements, ...rest } = dto;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (positionRequirements) {
        await tx.matchPositionRequirement.deleteMany({ where: { matchId } });
        await tx.matchPositionRequirement.createMany({
          data: positionRequirements.map((r) => ({
            matchId,
            positionGroup: r.positionGroup,
            requiredCount: r.requiredCount,
            strict: r.strict ?? false,
          })),
        });
      }
      const result = await tx.match.update({
        where: { id: matchId },
        data: { ...rest },
        include: { positionRequirements: true },
      });
      await this.outbox.write(tx, {
        eventType: 'MatchUpdated',
        aggregateType: 'Match',
        aggregateId: matchId,
        payload: { matchId, changes: Object.keys(dto) },
      });
      return result;
    });

    await this.audit.log({
      actorId: organizerId,
      action: 'match.update',
      entityType: 'Match',
      entityId: matchId,
      after: { changes: Object.keys(dto) },
    });
    return updated;
  }

  async publish(organizerId: string, matchId: string): Promise<Match> {
    const match = await this.getOwned(organizerId, matchId);
    if (match.status !== MatchStatus.DRAFT) {
      throw new BadRequestException(`Only draft matches can be published (current: ${match.status})`);
    }
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.match.update({
        where: { id: matchId },
        data: { status: MatchStatus.PUBLISHED },
      });
      await this.outbox.write(tx, {
        eventType: 'MatchPublished',
        aggregateType: 'Match',
        aggregateId: matchId,
        payload: { matchId, organizerId, startAt: match.startAt.toISOString() },
      });
      return updated;
    });
  }

  async cancel(organizerId: string, matchId: string, reason?: string): Promise<Match> {
    const match = await this.getOwned(organizerId, matchId);
    if (
      match.status === MatchStatus.COMPLETED ||
      match.status === MatchStatus.CANCELLED ||
      match.status === MatchStatus.IN_PROGRESS
    ) {
      throw new BadRequestException(`Cannot cancel a ${match.status} match`);
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.match.update({
        where: { id: matchId },
        data: { status: MatchStatus.CANCELLED },
      });
      // Organizer cancellation must not penalize players (spec §14).
      await tx.matchParticipant.updateMany({
        where: { matchId, joinStatus: { in: [JoinStatus.APPROVED, JoinStatus.WAITLISTED, JoinStatus.REQUESTED] } },
        data: { joinStatus: JoinStatus.CANCELLED, cancellationReason: 'ORGANIZER_CANCELLED' },
      });
      await this.outbox.write(tx, {
        eventType: 'MatchCancelled',
        aggregateType: 'Match',
        aggregateId: matchId,
        payload: { matchId, reason: reason ?? null },
      });
      return result;
    });
    await this.audit.log({
      actorId: organizerId,
      action: 'match.cancel',
      entityType: 'Match',
      entityId: matchId,
      after: { reason },
    });
    return updated;
  }

  async list(dto: ListMatchesDto) {
    const where: Prisma.MatchWhereInput = {
      visibility: MatchVisibility.PUBLIC,
      status: dto.status
        ? dto.status
        : { in: [MatchStatus.PUBLISHED, MatchStatus.FILLING, MatchStatus.FULL, MatchStatus.CONFIRMED] },
      startAt: {
        ...(dto.from ? { gte: dto.from } : { gte: new Date() }),
        ...(dto.to ? { lt: dto.to } : {}),
      },
      ...(dto.venueId ? { venueId: dto.venueId } : {}),
      ...(dto.matchType ? { matchType: dto.matchType } : {}),
      ...(dto.format ? { format: dto.format } : {}),
      ...(dto.skillMode ? { skillMode: dto.skillMode } : {}),
      ...(dto.city ? { venue: { city: { equals: dto.city, mode: 'insensitive' } } } : {}),
    };
    if (dto.joinable) {
      where.status = { in: [MatchStatus.PUBLISHED, MatchStatus.FILLING] };
      where.joinDeadline = { gt: new Date() };
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.match.findMany({
        where,
        include: {
          venue: { select: { id: true, name: true, city: true, latitude: true, longitude: true } },
          positionRequirements: true,
          _count: { select: { participants: { where: { joinStatus: JoinStatus.APPROVED } } } },
        },
        orderBy: { startAt: 'asc' },
        skip: dto.skip,
        take: dto.pageSize,
      }),
      this.prisma.match.count({ where }),
    ]);
    return paginated(
      items.map(({ _count, ...m }) => ({ ...m, approvedCount: _count.participants })),
      total,
      dto,
    );
  }

  async getById(matchId: string, viewerId?: string) {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: {
        venue: { select: { id: true, name: true, city: true, address: true, latitude: true, longitude: true } },
        pitch: { select: { id: true, name: true, surfaceType: true } },
        positionRequirements: true,
        organizer: { select: { id: true, profile: { select: { displayName: true, avatarUrl: true } } } },
        participants: {
          where: { joinStatus: { in: [JoinStatus.APPROVED, JoinStatus.WAITLISTED, JoinStatus.REQUESTED] } },
          select: {
            playerId: true,
            joinStatus: true,
            assignedPositionGroup: true,
            assignedTeam: true,
            waitlistPosition: true,
            player: { select: { profile: { select: { displayName: true, avatarUrl: true, verifiedRating: true } } } },
          },
        },
      },
    });
    if (!match) {
      throw new NotFoundException('Match not found');
    }
    if (match.visibility !== MatchVisibility.PUBLIC) {
      const isParticipant =
        viewerId && match.participants.some((p) => p.playerId === viewerId);
      const allowed = isParticipant || (await this.canViewNonPublicMatch(match, viewerId));
      if (!allowed) {
        throw new NotFoundException('Match not found');
      }
    }
    return match;
  }

  private async getOwned(organizerId: string, matchId: string): Promise<Match> {
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new NotFoundException('Match not found');
    }
    if (match.organizerId !== organizerId) {
      throw new ForbiddenException('Only the organizer can modify this match');
    }
    return match;
  }
}
