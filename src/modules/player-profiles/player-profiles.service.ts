import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AttendanceStatus,
  Prisma,
  RatingConfidence,
  RatingStatus,
  ScoreStatus,
} from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OutboxService } from '../../infra/outbox/outbox.service';
import { LEVEL_BAND_MIDPOINT } from '../auth/auth.service';
import { UpdateFootballProfileDto, UpdateProfileDto } from './dto/profile.dto';

/** Public profiles reduce coordinate precision to ~1.1 km (spec §30). */
const PUBLIC_COORD_PRECISION = 2;

@Injectable()
export class PlayerProfilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
  ) {}

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    return this.prisma.playerProfile.update({
      where: { userId },
      data: { ...dto },
    });
  }

  async updateFootballProfile(userId: string, dto: UpdateFootballProfileDto) {
    const existing = await this.prisma.playerProfile.findUnique({ where: { userId } });
    if (!existing) {
      throw new NotFoundException('Profile not found');
    }

    const data: Prisma.PlayerProfileUpdateInput = {
      primaryPositionGroup: dto.primaryPositionGroup,
      secondaryPositionGroups: dto.secondaryPositionGroups ?? [],
      preferredFoot: dto.preferredFoot,
      preferredFormats: dto.preferredFormats,
      preferredDays: dto.preferredDays,
      preferredTimeRanges: dto.preferredTimeRanges as Prisma.InputJsonValue,
      positionFlexibility: dto.positionFlexibility,
    };

    // Seed the provisional verified rating on first level declaration (spec §4).
    if (dto.selfDeclaredLevel && dto.selfDeclaredLevel !== existing.selfDeclaredLevel) {
      data.selfDeclaredLevel = dto.selfDeclaredLevel;
      if (existing.ratingStatus === RatingStatus.PROVISIONAL) {
        data.verifiedRating = LEVEL_BAND_MIDPOINT[dto.selfDeclaredLevel];
        data.ratingConfidence = RatingConfidence.LOW;
      }
    }

    const updated = await this.prisma.playerProfile.update({
      where: { userId },
      data,
    });

    const wasComplete = Boolean(existing.primaryPositionGroup && existing.selfDeclaredLevel);
    const isComplete = Boolean(updated.primaryPositionGroup && updated.selfDeclaredLevel);
    if (!wasComplete && isComplete) {
      await this.outbox.writeNow({
        eventType: 'PlayerProfileCompleted',
        aggregateType: 'PlayerProfile',
        aggregateId: updated.id,
        payload: { userId },
      });
    }
    return updated;
  }

  async getPublicProfile(playerUserId: string) {
    const profile = await this.prisma.playerProfile.findUnique({
      where: { userId: playerUserId },
      select: {
        userId: true,
        displayName: true,
        avatarUrl: true,
        coverUrl: true,
        bio: true,
        city: true,
        latitude: true,
        longitude: true,
        preferredFoot: true,
        selfDeclaredLevel: true,
        verifiedRating: true,
        ratingConfidence: true,
        primaryPositionGroup: true,
        secondaryPositionGroups: true,
        preferredFormats: true,
        positionFlexibility: true,
        visibility: true,
        createdAt: true,
      },
    });
    if (!profile || profile.visibility === 'PRIVATE') {
      throw new NotFoundException('Player not found');
    }

    const round = (v: number | null) =>
      v === null ? null : Number(v.toFixed(PUBLIC_COORD_PRECISION));

    const reliability = await this.prisma.reliabilityStat.findUnique({
      where: { playerId: playerUserId },
      select: { reliabilityScore: true, attendanceRate: true, matchesAttended: true },
    });

    return {
      ...profile,
      latitude: round(profile.latitude),
      longitude: round(profile.longitude),
      reliability,
    };
  }

  /** MVP-scope statistics (spec §17): only what is tracked automatically. */
  async getStats(playerUserId: string) {
    const profile = await this.prisma.playerProfile.findUnique({
      where: { userId: playerUserId },
      select: { displayName: true, primaryPositionGroup: true, verifiedRating: true, ratingConfidence: true },
    });
    if (!profile) {
      throw new NotFoundException('Player not found');
    }

    const attended: AttendanceStatus[] = [AttendanceStatus.PRESENT, AttendanceStatus.LATE];
    const [participations, reliability, ratingAgg, goalsAgg, mvpAwards] = await Promise.all([
      this.prisma.matchParticipant.findMany({
        where: {
          playerId: playerUserId,
          attendanceStatus: { in: attended },
          match: { score: { status: ScoreStatus.LOCKED } },
        },
        include: {
          match: {
            select: {
              score: { select: { teamAScore: true, teamBScore: true } },
              startAt: true,
              venue: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { match: { startAt: 'desc' } },
      }),
      this.prisma.reliabilityStat.findUnique({ where: { playerId: playerUserId } }),
      this.prisma.playerMatchRating.aggregate({
        where: { ratedPlayerId: playerUserId },
        _avg: { sportsmanshipScore: true, teamworkScore: true },
        _count: true,
      }),
      this.prisma.goal.aggregate({
        where: { playerId: playerUserId, confirmed: true },
        _sum: { count: true },
      }),
      this.prisma.match.count({ where: { mvpPlayerIds: { has: playerUserId } } }),
    ]);

    let wins = 0;
    let draws = 0;
    let losses = 0;
    const form: string[] = [];
    const venueCounts = new Map<string, { name: string; count: number }>();
    for (const p of participations) {
      const score = p.match.score!;
      const result =
        p.assignedTeam === null || score.teamAScore === score.teamBScore
          ? 'D'
          : (p.assignedTeam === 'A') === score.teamAScore > score.teamBScore
            ? 'W'
            : 'L';
      if (result === 'W') wins += 1;
      else if (result === 'D') draws += 1;
      else losses += 1;
      if (form.length < 5) {
        form.push(result);
      }
      if (p.match.venue) {
        const entry = venueCounts.get(p.match.venue.id) ?? { name: p.match.venue.name, count: 0 };
        entry.count += 1;
        venueCounts.set(p.match.venue.id, entry);
      }
    }
    const favoriteVenue =
      [...venueCounts.entries()].sort((a, b) => b[1].count - a[1].count)[0]?.[1].name ?? null;

    const wouldPlayAgainCount = await this.prisma.playerMatchRating.count({
      where: { ratedPlayerId: playerUserId, wouldPlayAgain: true },
    });
    const totalRatings = ratingAgg._count;

    return {
      displayName: profile.displayName,
      preferredPosition: profile.primaryPositionGroup,
      verifiedRating: profile.verifiedRating,
      ratingConfidence: profile.ratingConfidence,
      matchesPlayed: participations.length,
      wins,
      draws,
      losses,
      winRate: participations.length > 0 ? Math.round((wins / participations.length) * 100) / 100 : 0,
      goals: goalsAgg._sum.count ?? 0,
      mvpAwards,
      attendanceRate: reliability?.attendanceRate ?? null,
      noShowCount: reliability?.noShowCount ?? 0,
      reliabilityScore: reliability?.reliabilityScore ?? null,
      sportsmanshipAverage: ratingAgg._avg.sportsmanshipScore,
      teamworkAverage: ratingAgg._avg.teamworkScore,
      wouldPlayAgainPercent:
        totalRatings > 0 ? Math.round((wouldPlayAgainCount / totalRatings) * 100) : null,
      favoriteVenue,
      currentForm: form.join(''),
    };
  }
}
