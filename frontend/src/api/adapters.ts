import type {
  CurrentUser,
  Match,
  MatchFormat,
  MatchIntent,
  NextGame,
  PlayerLite,
  PositionGroup,
  SkillLevel,
  TeamBalance,
  Tournament,
  TournamentStatus,
  Venue,
} from '@/data/types';

/**
 * Maps backend JSON (Prisma-shaped) onto the UI types the screens already
 * consume. Kept defensive (optional chaining + fallbacks) so shape drift
 * degrades gracefully rather than crashing a screen.
 */

// Loose view of a backend record; adapters read known fields off it.
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function num(v: unknown, fallback = 0): number {
  const n = typeof v === 'string' ? parseFloat(v) : (v as number);
  return Number.isFinite(n) ? n : fallback;
}

/** "Today · 8:00 PM" / "Tue · 7:00 PM" — manual to avoid Hermes Intl gaps. */
function whenLabel(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  let h = d.getHours();
  const m = d.getMinutes();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  const time = `${h}:${String(m).padStart(2, '0')} ${ampm}`;
  const today = new Date();
  const day = d.toDateString() === today.toDateString() ? 'Today' : WEEKDAYS[d.getDay()];
  return `${day} · ${time}`;
}

const POSITION_MAP: Record<string, PositionGroup> = {
  GK: 'GK',
  DEF: 'DEF',
  MID: 'MID',
  WING: 'MID',
  ATT: 'ATT',
  FLEX: 'FLEX',
};
function mapPosition(g?: string): PositionGroup {
  return (g && POSITION_MAP[g]) || 'FLEX';
}

const SKILL_MODE_MAP: Record<string, SkillLevel> = {
  OPEN: 'Casual',
  BEGINNER_FRIENDLY: 'Beginner',
  RANGE_SOFT: 'Intermediate',
  RANGE_STRICT: 'Intermediate',
  ORGANIZER_APPROVAL: 'Intermediate',
  BALANCED: 'Intermediate',
  COMPETITIVE: 'Competitive',
};
function skillFromMode(mode?: string): SkillLevel {
  return (mode && SKILL_MODE_MAP[mode]) || 'Casual';
}

/** Backend SkillLevel enum → UI label (for profile/self-declared level). */
const SKILL_LEVEL_MAP: Record<string, SkillLevel> = {
  BEGINNER: 'Beginner',
  RECREATIONAL: 'Casual',
  INTERMEDIATE: 'Intermediate',
  ADVANCED: 'Competitive',
  COMPETITIVE: 'Competitive',
  ELITE: 'Semi-pro',
};

const INTENT_MAP: Record<string, MatchIntent> = {
  CASUAL: 'Casual',
  BALANCED: 'Balanced',
  COMPETITIVE: 'Competitive',
  TRAINING: 'Training',
};

/** "1 MID, 1 DEF" summary from a list of open position groups. */
function summarizeNeeds(groups: string[] = []): string | undefined {
  if (groups.length === 0) return undefined;
  const counts = new Map<string, number>();
  for (const g of groups) counts.set(g, (counts.get(g) ?? 0) + 1);
  return [...counts.entries()].map(([g, c]) => `${c} ${g}`).join(', ');
}

function initialsOf(name: string): string {
  return name
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function playerFrom(p: Json): PlayerLite {
  const name = p?.player?.profile?.displayName ?? p?.profile?.displayName ?? 'Player';
  return {
    id: p?.playerId ?? p?.id ?? name,
    name,
    initials: initialsOf(name),
    position: mapPosition(p?.assignedPositionGroup),
    skill: 'Intermediate',
    reliability: Math.round(num(p?.player?.profile?.verifiedRating, 0) * 10),
  };
}

/** Summary shape (from GET /matches, /home, /matches/recommended). */
export function toMatch(m: Json): Match {
  const total = num(m?.playerCapacity, 0);
  const participants: Json[] = (m?.participants as Json[]) ?? [];
  const approvedFromParticipants = participants.filter((p) => p?.joinStatus === 'APPROVED').length;
  // list/recommend give approvedCount; getById gives the participants array instead.
  const filled = m?.approvedCount != null ? num(m.approvedCount) : approvedFromParticipants;
  const openGroups: string[] = (m?.openPositions as string[]) ?? [];
  const reqs: Json[] = (m?.positionRequirements as Json[]) ?? [];
  const positionNeeds = reqs.map((r) => ({
    group: mapPosition(r?.positionGroup),
    filled: num(r?.filledCount, 0),
    total: num(r?.requiredCount, 0),
  }));
  const openFromReqs = reqs.filter((r) => num(r?.filledCount) < num(r?.requiredCount)).map((r) => r?.positionGroup as string);
  const open = openGroups.length ? openGroups : openFromReqs;

  return {
    id: m?.id,
    title: m?.name ?? 'Match',
    format: (m?.format as MatchFormat) ?? '5v5',
    intent: INTENT_MAP[m?.matchType] ?? 'Casual',
    skill: skillFromMode(m?.skillMode),
    venueName: m?.venue?.name ?? 'TBD',
    distanceKm: m?.distanceKm != null ? num(m.distanceKm) : 0,
    when: whenLabel(m?.startAt),
    pricePerPlayer: num(m?.pricePerPlayer, 0),
    spotsTotal: total,
    spotsLeft: Math.max(0, total - filled),
    needsPosition: open[0] ? mapPosition(open[0]) : undefined,
    needsSummary: summarizeNeeds(open),
    positionNeeds,
    balance: (m?.teamBalance as TeamBalance) ?? 'Balanced',
    organizer: m?.organizer?.profile?.displayName ?? '',
    players: ((m?.participants as Json[]) ?? []).map(playerFrom),
    friendsPlaying: [],
    teamA: ((m?.participants as Json[]) ?? [])
      .filter((p) => p?.assignedTeam === 'A' || p?.assignedTeam === 'HOME')
      .map((p) => ({ group: mapPosition(p?.assignedPositionGroup), playerName: p?.player?.profile?.displayName })),
    teamB: ((m?.participants as Json[]) ?? [])
      .filter((p) => p?.assignedTeam === 'B' || p?.assignedTeam === 'AWAY')
      .map((p) => ({ group: mapPosition(p?.assignedPositionGroup), playerName: p?.player?.profile?.displayName })),
  };
}

export function toNextGame(item: Json): NextGame {
  const m = item?.match ?? item;
  return {
    id: m?.id,
    title: m?.name ?? 'Your match',
    when: whenLabel(m?.startAt),
    venueName: m?.venue?.name ?? 'TBD',
    area: m?.venue?.city ?? '',
    distanceKm: 0,
    paid: item?.paymentStatus === 'PAID' || item?.paymentStatus === 'CONFIRMED',
  };
}

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());
}

export function toVenue(v: Json): Venue {
  const pitches: Json[] = (v?.pitches as Json[]) ?? [];
  const prices = pitches.map((p) => num(p?.basePrice)).filter((n) => n > 0);
  const amenities = (
    [
      [v?.floodlights, 'Floodlights'],
      [v?.parkingAvailable, 'Parking'],
      [v?.changingRooms, 'Changing rooms'],
      [v?.showers, 'Showers'],
      [v?.cafe, 'Café'],
      [v?.wifi, 'Wi-Fi'],
    ] as [unknown, string][]
  )
    .filter(([flag]) => Boolean(flag))
    .map(([, label]) => label);
  const sizes = [...new Set(pitches.map((p) => p?.formatSupported).filter(Boolean) as string[])];

  return {
    id: v?.id,
    name: v?.name ?? 'Venue',
    area: v?.city ?? v?.address ?? '',
    distanceKm: v?.distanceKm != null ? num(v.distanceKm) : 0,
    rating: num(v?.ratingAverage, 0),
    reviews: num(v?.ratingCount, 0),
    pricePerHour: prices.length ? Math.min(...prices) : 0,
    surface: pitches[0]?.surfaceType ? titleCase(pitches[0].surfaceType as string) : 'Turf',
    sizes,
    amenities,
    nextSlots: [],
    favorite: Boolean(v?.isFavorite),
    latitude: v?.latitude != null ? num(v.latitude) : undefined,
    longitude: v?.longitude != null ? num(v.longitude) : undefined,
    phone: (v?.phone as string) ?? undefined,
    email: (v?.email as string) ?? undefined,
    website: (v?.website as string) ?? undefined,
    instagram: (v?.instagram as string) ?? undefined,
  };
}

const TOURNAMENT_STATUS_MAP: Record<string, TournamentStatus> = {
  REGISTRATION_OPEN: 'Registering',
  PUBLISHED: 'Registering',
  FULL: 'Full',
  IN_PROGRESS: 'Live',
  ACTIVE: 'Live',
};

export function toTournament(c: Json): Tournament {
  return {
    id: c?.id,
    name: c?.name ?? 'Competition',
    format: (c?.format as MatchFormat) ?? '7v7',
    prize: c?.prizeDescription ?? (c?.prizePool ? `KES ${num(c.prizePool).toLocaleString('en-KE')}` : 'Trophy'),
    venueName: c?.venue?.name ?? c?.location ?? 'TBD',
    date: whenLabel(c?.startAt).split(' · ')[0] || 'TBD',
    teamsJoined: num(c?.registeredTeamCount ?? c?._count?.teams, 0),
    teamsMax: num(c?.maxTeams, 0),
    entryFee: num(c?.entryFee, 0),
    status: TOURNAMENT_STATUS_MAP[c?.status] ?? 'Registering',
  };
}

export function toCurrentUser(me: Json, stats?: Json): CurrentUser {
  const profile = me?.profile ?? {};
  const name = profile?.displayName ?? 'Player';
  return {
    name,
    firstName: name.split(' ')[0],
    initials: initialsOf(name),
    area: profile?.city ?? '',
    position: mapPosition(profile?.primaryPositionGroup),
    preferredFoot:
      profile?.preferredFoot === 'LEFT'
        ? 'Left foot'
        : profile?.preferredFoot === 'BOTH'
          ? 'Both feet'
          : 'Right foot',
    skill: SKILL_LEVEL_MAP[profile?.selfDeclaredLevel] ?? 'Intermediate',
    levelProvisional: !profile?.ratingConfidence || profile?.ratingConfidence === 'LOW',
    reliability: Math.round(num(stats?.reliabilityScore ?? profile?.reliabilityScore, 0)),
    attendance: Math.round(num(stats?.attendanceRate, 0)),
    wouldPlay: Math.round(num(stats?.wouldPlayAgainRate, 0)),
    levelScore: num(stats?.verifiedRating ?? profile?.verifiedRating, 0),
    sportsmanship: num(stats?.sportsmanshipRating, 0),
    noShows: num(stats?.noShowCount, 0),
    reliabilityStreak: num(stats?.reliabilityStreak, 0),
    matchesPlayed: num(stats?.matchesPlayed, 0),
    wins: num(stats?.wins, 0),
    mvpAwards: num(stats?.mvpCount, 0),
    winRate: Math.round(num(stats?.winRate, 0)),
  };
}
