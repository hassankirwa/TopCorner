import { PositionGroup } from '@prisma/client';

/**
 * Pure scoring function for match recommendations (spec §11 weights).
 * All component scores are 0..1; the weighted total is 0..100 plus modifiers.
 */
export interface ScoringInput {
  distanceKm: number | null;
  radiusKm: number;
  /** 0 = Sunday … 6 = Saturday, in venue-local time */
  matchDay: number;
  matchStartHour: number;
  preferredDays: number[];
  preferredTimeRanges: { start: string; end: string }[];
  playerRating: number | null;
  matchMinRating: number | null;
  matchMaxRating: number | null;
  openPositionGroups: PositionGroup[];
  primaryPosition: PositionGroup | null;
  secondaryPositions: PositionGroup[];
  isFavoriteVenue: boolean;
  friendsInMatch: number;
  hoursUntilStart: number;
  fillRatio: number;
  /** Attended matches at this venue in the last 90 days (venue affinity). */
  venueVisitCount?: number;
  /** Non-friend participants the player has shared matches with before. */
  coPlayersInMatch?: number;
  /** 0..1 fit of the match hour against the player's historical play hours. */
  historicalHourFit?: number | null;
}

export const WEIGHTS = {
  proximity: 25,
  time: 20,
  skill: 20,
  position: 20,
  social: 10,
  venue: 5,
} as const;

export function scoreMatch(input: ScoringInput): number {
  const proximity =
    input.distanceKm === null
      ? 0.5
      : Math.max(0, 1 - input.distanceKm / input.radiusKm);

  let time = 0.5;
  if (input.preferredDays.length > 0) {
    time = input.preferredDays.includes(input.matchDay) ? 1 : 0.2;
  }
  if (input.preferredTimeRanges.length > 0) {
    const inRange = input.preferredTimeRanges.some((r) => {
      const startHour = Number(r.start.split(':')[0]);
      const endHour = Number(r.end.split(':')[0]);
      return input.matchStartHour >= startHour && input.matchStartHour < endHour;
    });
    time = (time + (inRange ? 1 : 0.2)) / 2;
  }
  // Observed behavior outweighs declared preferences once history exists
  if (input.historicalHourFit !== null && input.historicalHourFit !== undefined) {
    time = 0.4 * time + 0.6 * input.historicalHourFit;
  }

  let skill = 0.7; // unknown rating: neutral-ish
  if (input.playerRating !== null) {
    const mid =
      input.matchMinRating !== null && input.matchMaxRating !== null
        ? (input.matchMinRating + input.matchMaxRating) / 2
        : input.matchMinRating ?? input.matchMaxRating;
    skill = mid === null ? 0.8 : Math.max(0, 1 - Math.abs(input.playerRating - mid) / 1.5);
  }

  let position = 0.3; // joinable but no structured need
  if (input.openPositionGroups.length > 0) {
    if (input.primaryPosition && input.openPositionGroups.includes(input.primaryPosition)) {
      position = 1;
    } else if (input.secondaryPositions.some((p) => input.openPositionGroups.includes(p))) {
      position = 0.7;
    } else {
      position = 0.15;
    }
  }

  // Friends count fully; previous co-players count partially (spec §11 modifiers)
  const social = Math.min(1, (input.friendsInMatch + (input.coPlayersInMatch ?? 0) * 0.4) / 3);
  const venue = input.isFavoriteVenue ? 1 : 0;

  let score =
    proximity * WEIGHTS.proximity +
    time * WEIGHTS.time +
    skill * WEIGHTS.skill +
    position * WEIGHTS.position +
    social * WEIGHTS.social +
    venue * WEIGHTS.venue;

  // Urgency bonus: matches needing players soon get a lift (spec §11 modifiers)
  if (input.hoursUntilStart <= 24 && input.fillRatio < 1) {
    score += 5 * (1 - input.hoursUntilStart / 24);
  }
  // Nearly-full matches are more likely to actually happen
  if (input.fillRatio >= 0.6 && input.fillRatio < 1) {
    score += 3;
  }
  // Venue affinity: places the player keeps coming back to (up to +5)
  if (input.venueVisitCount && input.venueVisitCount > 0) {
    score += Math.min(5, input.venueVisitCount * 1.5);
  }
  return Math.round(score * 100) / 100;
}
