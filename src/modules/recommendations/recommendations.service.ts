import { Injectable } from '@nestjs/common';
import { JoinStatus, MatchStatus, MatchVisibility, SkillMode } from '@prisma/client';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { distanceKm } from '../venues/venues.service';
import { VENUE_UTC_OFFSET } from '../availability/availability.service';
import { FriendshipsService } from '../community/friendships.service';
import { TeamsService } from '../teams/teams.service';
import { scoreMatch } from './recommendation-scorer';

const DEFAULT_RADIUS_KM = 25;

@Injectable()
export class RecommendationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly friendships: FriendshipsService,
    private readonly teams: TeamsService,
  ) {}

  /**
   * Candidate filter + weighted scoring (spec §11). Returns matches sorted by
   * recommendation score, best first.
   */
  async recommend(userId: string, limit = 20) {
    const profile = await this.prisma.playerProfile.findUnique({ where: { userId } });
    const now = new Date();
    const [friendIds, teammateIds] = await Promise.all([
      this.friendships.friendIdsOf(userId),
      this.teams.teammateIdsOf(userId),
    ]);

    const [candidates, myParticipations, favorites, myMatches] = await Promise.all([
      this.prisma.match.findMany({
        where: {
          OR: [
            { visibility: MatchVisibility.PUBLIC },
            // FRIENDS/TEAM matches this player is allowed to see (spec §11 candidate filter)
            ...(friendIds.length > 0
              ? [{ visibility: MatchVisibility.FRIENDS, organizerId: { in: friendIds } }]
              : []),
            ...(teammateIds.length > 0
              ? [{ visibility: MatchVisibility.TEAM, organizerId: { in: teammateIds } }]
              : []),
          ],
          status: { in: [MatchStatus.PUBLISHED, MatchStatus.FILLING] },
          startAt: { gt: now },
          joinDeadline: { gt: now },
          organizerId: { not: userId },
        },
        include: {
          venue: { select: { id: true, name: true, city: true, latitude: true, longitude: true } },
          positionRequirements: true,
          participants: {
            where: { joinStatus: JoinStatus.APPROVED },
            select: { playerId: true },
          },
          _count: { select: { participants: { where: { joinStatus: JoinStatus.APPROVED } } } },
        },
        orderBy: { startAt: 'asc' },
        take: 200,
      }),
      this.prisma.matchParticipant.findMany({
        where: { playerId: userId, joinStatus: { in: [JoinStatus.APPROVED, JoinStatus.WAITLISTED, JoinStatus.REQUESTED] } },
        select: { matchId: true },
      }),
      this.prisma.venueFavorite.findMany({ where: { userId }, select: { venueId: true } }),
      this.prisma.matchParticipant.findMany({
        where: { playerId: userId, joinStatus: JoinStatus.APPROVED, match: { startAt: { gt: now } } },
        select: { match: { select: { startAt: true, endAt: true } } },
      }),
    ]);

    const joinedIds = new Set(myParticipations.map((p) => p.matchId));
    const favoriteVenueIds = new Set(favorites.map((f) => f.venueId));
    const mySchedule = myMatches.map((p) => p.match);
    const rating = profile?.verifiedRating ?? null;
    const friendSet = new Set(friendIds);
    const history = await this.playHistory(userId);

    const scored = candidates
      .filter((m) => !joinedIds.has(m.id))
      // No conflicting personal schedule
      .filter((m) => !mySchedule.some((s) => s.startAt < m.endAt && m.startAt < s.endAt))
      // Skill-compatible or approvable
      .filter((m) => {
        if (rating === null) {
          return m.skillMode !== SkillMode.COMPETITIVE;
        }
        const inRange =
          (m.minRating === null || rating >= m.minRating) &&
          (m.maxRating === null || rating <= m.maxRating);
        if (m.skillMode === SkillMode.RANGE_STRICT || m.skillMode === SkillMode.COMPETITIVE) {
          return inRange;
        }
        return true;
      })
      .map((m) => {
        const dist =
          profile?.latitude != null && profile.longitude != null && m.venue
            ? distanceKm(profile.latitude, profile.longitude, m.venue.latitude, m.venue.longitude)
            : null;
        const localStart = new Date(m.startAt.getTime() + 3 * 3_600_000);
        const openPositions = m.positionRequirements
          .filter((r) => r.filledCount < r.requiredCount)
          .map((r) => r.positionGroup);
        const score = scoreMatch({
          distanceKm: dist,
          radiusKm: DEFAULT_RADIUS_KM,
          matchDay: localStart.getUTCDay(),
          matchStartHour: localStart.getUTCHours(),
          preferredDays: profile?.preferredDays ?? [],
          preferredTimeRanges:
            (profile?.preferredTimeRanges as { start: string; end: string }[] | null) ?? [],
          playerRating: rating,
          matchMinRating: m.minRating,
          matchMaxRating: m.maxRating,
          openPositionGroups: openPositions,
          primaryPosition: profile?.primaryPositionGroup ?? null,
          secondaryPositions: profile?.secondaryPositionGroups ?? [],
          isFavoriteVenue: m.venue ? favoriteVenueIds.has(m.venue.id) : false,
          friendsInMatch: m.participants.filter((p) => friendSet.has(p.playerId)).length,
          coPlayersInMatch: m.participants.filter(
            (p) => !friendSet.has(p.playerId) && history.coPlayerIds.has(p.playerId),
          ).length,
          venueVisitCount: m.venue ? (history.venueVisits.get(m.venue.id) ?? 0) : 0,
          historicalHourFit: history.hourFit(localStart.getUTCHours()),
          hoursUntilStart: (m.startAt.getTime() - now.getTime()) / 3_600_000,
          fillRatio: m._count.participants / m.playerCapacity,
        });
        return { match: m, distanceKm: dist, score, openPositions };
      })
      .filter((c) => c.distanceKm === null || c.distanceKm <= DEFAULT_RADIUS_KM)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    return scored.map(({ match, distanceKm: dist, score, openPositions }) => {
      const { _count, positionRequirements: _requirements, participants: _participants, ...rest } = match;
      return {
        ...rest,
        approvedCount: _count.participants,
        openPositions,
        distanceKm: dist === null ? null : Math.round(dist * 10) / 10,
        recommendationScore: score,
      };
    });
  }

  /**
   * Behavioral signals from the last 90 days of attended matches (spec §31
   * Phase 4 advanced recommendations): venue affinity, co-player affinity,
   * and the player's historical play-hour distribution.
   */
  private async playHistory(userId: string) {
    const since = new Date(Date.now() - 90 * 24 * 3_600_000);
    const attended = await this.prisma.matchParticipant.findMany({
      where: {
        playerId: userId,
        attendanceStatus: { in: ['PRESENT', 'LATE'] },
        match: { startAt: { gte: since, lte: new Date() } },
      },
      select: { matchId: true, match: { select: { venueId: true, startAt: true } } },
    });

    const venueVisits = new Map<string, number>();
    const hourCounts = new Array<number>(24).fill(0);
    for (const p of attended) {
      if (p.match.venueId) {
        venueVisits.set(p.match.venueId, (venueVisits.get(p.match.venueId) ?? 0) + 1);
      }
      const localHour = new Date(p.match.startAt.getTime() + 3 * 3_600_000).getUTCHours();
      hourCounts[localHour] += 1;
    }

    const matchIds = attended.map((p) => p.matchId);
    const coPlayerIds = new Set<string>();
    if (matchIds.length > 0) {
      const coParticipants = await this.prisma.matchParticipant.findMany({
        where: {
          matchId: { in: matchIds },
          playerId: { not: userId },
          joinStatus: JoinStatus.APPROVED,
        },
        select: { playerId: true },
      });
      for (const c of coParticipants) {
        coPlayerIds.add(c.playerId);
      }
    }

    const maxHourCount = Math.max(...hourCounts);
    return {
      venueVisits,
      coPlayerIds,
      // 0..1 fit; null when there is no history (declared preferences rule)
      hourFit: (hour: number): number | null =>
        maxHourCount === 0
          ? null
          : (hourCounts[hour] + 0.5 * (hourCounts[(hour + 23) % 24] + hourCounts[(hour + 1) % 24])) /
            (maxHourCount * 2),
    };
  }

  /** The strongest currently joinable match today (spec §11 Play Tonight card). */
  async playTonight(userId: string) {
    const now = new Date();
    // Venue-local midnight
    const local = new Date(now.getTime() + 3 * 3_600_000);
    const endOfDayLocal = new Date(
      `${local.toISOString().slice(0, 10)}T23:59:59${VENUE_UTC_OFFSET}`,
    );
    const all = await this.recommend(userId, 50);
    const tonight = all.filter((m) => m.startAt > now && m.startAt <= endOfDayLocal);
    return tonight.length > 0 ? tonight[0] : null;
  }

  async home(userId: string) {
    const now = new Date();
    const [playTonight, recommended, upcoming, favorites] = await Promise.all([
      this.playTonight(userId),
      this.recommend(userId, 5),
      this.prisma.matchParticipant.findMany({
        where: {
          playerId: userId,
          joinStatus: { in: [JoinStatus.APPROVED, JoinStatus.WAITLISTED] },
          match: { startAt: { gt: now }, status: { notIn: [MatchStatus.CANCELLED] } },
        },
        include: {
          match: {
            include: { venue: { select: { id: true, name: true, city: true } } },
          },
        },
        orderBy: { match: { startAt: 'asc' } },
        take: 5,
      }),
      this.prisma.venueFavorite.findMany({
        where: { userId },
        include: { venue: { select: { id: true, name: true, city: true, ratingAverage: true } } },
        take: 5,
      }),
    ]);
    return {
      playTonight,
      recommended,
      upcomingMatches: upcoming.map((p) => ({
        joinStatus: p.joinStatus,
        paymentStatus: p.paymentStatus,
        assignedPositionGroup: p.assignedPositionGroup,
        match: p.match,
      })),
      favoriteVenues: favorites.map((f) => f.venue),
    };
  }
}
