/**
 * Frontend domain types — UI-shaped and lightweight; replaced by generated API
 * types when the backend is wired up.
 */

export type SkillLevel = 'Beginner' | 'Casual' | 'Intermediate' | 'Competitive' | 'Semi-pro';

export type MatchFormat = '5v5' | '6v6' | '7v7' | '8v8' | '11v11';

export type PositionGroup = 'GK' | 'DEF' | 'MID' | 'ATT' | 'FLEX';

export type MatchIntent = 'Casual' | 'Balanced' | 'Competitive' | 'Training';

export type TeamBalance = 'Balanced' | 'Slightly uneven' | 'Organizer review';

export interface PositionNeed {
  group: PositionGroup;
  filled: number;
  total: number;
}

export interface PlayerLite {
  id: string;
  name: string;
  initials: string;
  position: PositionGroup;
  skill: SkillLevel;
  reliability: number;
  isFriend?: boolean;
}

/** One row in a team layout (a position slot, filled or open). */
export interface SlotAssignment {
  group: PositionGroup;
  playerName?: string;
}

export interface Match {
  id: string;
  title: string;
  format: MatchFormat;
  intent: MatchIntent;
  skill: SkillLevel;
  venueName: string;
  distanceKm: number;
  when: string;
  pricePerPlayer: number;
  spotsLeft: number;
  spotsTotal: number;
  needsPosition?: PositionGroup;
  /** Short "1 GK, 1 DEF" style summary of open slots. */
  needsSummary?: string;
  positionNeeds: PositionNeed[];
  balance: TeamBalance;
  organizer: string;
  players: PlayerLite[];
  friendsPlaying: PlayerLite[];
  teamA: SlotAssignment[];
  teamB: SlotAssignment[];
}

/** The user's own confirmed upcoming game (Home "your next game"). */
export interface NextGame {
  id: string;
  title: string;
  when: string;
  venueName: string;
  area: string;
  distanceKm: number;
  paid: boolean;
}

export interface Venue {
  id: string;
  name: string;
  area: string;
  distanceKm: number;
  rating: number;
  reviews: number;
  pricePerHour: number;
  surface: string;
  sizes: string[];
  amenities: string[];
  nextSlots: string[];
  favorite?: boolean;
  latitude?: number;
  longitude?: number;
  phone?: string;
  email?: string;
  website?: string;
  instagram?: string;
}

export type TournamentStatus = 'Registering' | 'Full' | 'Live';

export interface Tournament {
  id: string;
  name: string;
  format: MatchFormat;
  prize: string;
  venueName: string;
  date: string;
  teamsJoined: number;
  teamsMax: number;
  entryFee: number;
  status: TournamentStatus;
}

export interface LeagueRow {
  id: string;
  name: string;
  format: MatchFormat;
  matchday: string;
  teams: number;
  position?: number;
}

export interface CurrentUser {
  name: string;
  firstName: string;
  initials: string;
  area: string;
  position: PositionGroup;
  preferredFoot: string;
  skill: SkillLevel;
  levelProvisional: boolean;
  reliability: number;
  attendance: number;
  wouldPlay: number;
  levelScore: number;
  sportsmanship: number;
  noShows: number;
  reliabilityStreak: number;
  matchesPlayed: number;
  wins: number;
  mvpAwards: number;
  winRate: number;
}
