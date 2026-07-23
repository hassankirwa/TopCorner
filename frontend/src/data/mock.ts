import type {
  CurrentUser,
  LeagueRow,
  Match,
  NextGame,
  PlayerLite,
  Tournament,
  Venue,
} from '@/data/types';

/**
 * Mock data mirroring the TOPCORNER design prototype. Swapped for live API data
 * when the backend is wired up.
 */

export const currentUser: CurrentUser = {
  name: 'Jordan Reyes',
  firstName: 'Jordan',
  initials: 'JR',
  area: 'Westlands',
  position: 'MID',
  preferredFoot: 'Right foot',
  skill: 'Intermediate',
  levelProvisional: true,
  reliability: 94,
  attendance: 96,
  wouldPlay: 98,
  levelScore: 3.9,
  sportsmanship: 4.8,
  noShows: 0,
  reliabilityStreak: 12,
  matchesPlayed: 47,
  wins: 21,
  mvpAwards: 6,
  winRate: 45,
};

function p(
  id: string,
  name: string,
  position: PlayerLite['position'],
  skill: PlayerLite['skill'],
  reliability: number,
  isFriend = false,
): PlayerLite {
  const initials = name
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return { id, name, initials, position, skill, reliability, isFriend };
}

const roster: PlayerLite[] = [
  p('u1', 'Brian Otieno', 'GK', 'Intermediate', 92, true),
  p('u2', 'Musa Khan', 'DEF', 'Competitive', 88, true),
  p('u3', 'Allan Kip', 'DEF', 'Intermediate', 74),
  p('u4', 'Hassan Ali', 'MID', 'Intermediate', 95, true),
  p('u5', 'Denis Ochieng', 'MID', 'Casual', 61),
  p('u6', 'Peter Njoroge', 'DEF', 'Competitive', 83),
  p('u7', 'Mark Lang', 'DEF', 'Intermediate', 79, true),
  p('u8', 'Ian Mutua', 'MID', 'Intermediate', 70),
];

export const nextGame: NextGame = {
  id: 'm2',
  title: 'Tuesday 5v5 Kickabout',
  when: 'Today · 7:00 PM',
  venueName: 'Riverside Arena',
  area: 'Downtown',
  distanceKm: 1.2,
  paid: true,
};

export const matches: Match[] = [
  {
    id: 'm1',
    title: 'Thursday Night 7s',
    format: '7v7',
    intent: 'Balanced',
    skill: 'Intermediate',
    venueName: 'GreenPark Arena',
    distanceKm: 3.2,
    when: 'Tonight · 8:00 PM',
    pricePerPlayer: 9,
    spotsLeft: 2,
    spotsTotal: 14,
    needsPosition: 'MID',
    needsSummary: '1 MID',
    positionNeeds: [
      { group: 'GK', filled: 1, total: 1 },
      { group: 'DEF', filled: 3, total: 4 },
      { group: 'MID', filled: 3, total: 5 },
      { group: 'ATT', filled: 3, total: 4 },
    ],
    balance: 'Balanced',
    organizer: 'Hassan Ali',
    players: roster,
    friendsPlaying: roster.filter((r) => r.isFriend).slice(0, 3),
    teamA: [
      { group: 'GK', playerName: 'Brian' },
      { group: 'DEF', playerName: 'Musa' },
      { group: 'DEF', playerName: 'Allan' },
      { group: 'MID', playerName: 'Hassan' },
    ],
    teamB: [
      { group: 'GK' },
      { group: 'DEF', playerName: 'Peter' },
      { group: 'DEF', playerName: 'Mark' },
      { group: 'MID', playerName: 'Alex' },
    ],
  },
  {
    id: 'm2',
    title: 'Tuesday 5v5 Kickabout',
    format: '5v5',
    intent: 'Casual',
    skill: 'Intermediate',
    venueName: 'Riverside Arena',
    distanceKm: 1.2,
    when: 'Tue · 7:00 PM',
    pricePerPlayer: 9,
    spotsLeft: 2,
    spotsTotal: 10,
    needsPosition: 'GK',
    needsSummary: '1 GK, 1 DEF',
    positionNeeds: [
      { group: 'GK', filled: 0, total: 1 },
      { group: 'DEF', filled: 1, total: 2 },
      { group: 'MID', filled: 2, total: 2 },
      { group: 'ATT', filled: 2, total: 2 },
    ],
    balance: 'Slightly uneven',
    organizer: 'Brian Otieno',
    players: roster.slice(0, 8),
    friendsPlaying: roster.filter((r) => r.isFriend).slice(0, 2),
    teamA: [
      { group: 'GK' },
      { group: 'DEF', playerName: 'Ian' },
      { group: 'MID', playerName: 'Denis' },
    ],
    teamB: [
      { group: 'GK', playerName: 'Brian' },
      { group: 'DEF' },
      { group: 'MID', playerName: 'Mark' },
    ],
  },
  {
    id: 'm3',
    title: 'Sunday League Prep',
    format: '7v7',
    intent: 'Competitive',
    skill: 'Competitive',
    venueName: 'Greenfield Park',
    distanceKm: 4.4,
    when: 'Sun · 4:00 PM',
    pricePerPlayer: 12,
    spotsLeft: 3,
    spotsTotal: 14,
    needsPosition: 'MID',
    needsSummary: '2 MID, 1 GK',
    positionNeeds: [
      { group: 'GK', filled: 1, total: 2 },
      { group: 'DEF', filled: 4, total: 4 },
      { group: 'MID', filled: 4, total: 6 },
      { group: 'ATT', filled: 2, total: 2 },
    ],
    balance: 'Balanced',
    organizer: 'Peter Njoroge',
    players: roster.slice(0, 7),
    friendsPlaying: roster.filter((r) => r.isFriend).slice(0, 1),
    teamA: [
      { group: 'GK', playerName: 'Brian' },
      { group: 'DEF', playerName: 'Musa' },
      { group: 'MID' },
    ],
    teamB: [
      { group: 'GK' },
      { group: 'DEF', playerName: 'Peter' },
      { group: 'MID' },
    ],
  },
  {
    id: 'm4',
    title: 'Friday Casual Kickabout',
    format: '5v5',
    intent: 'Casual',
    skill: 'Casual',
    venueName: 'The Cage',
    distanceKm: 2.4,
    when: 'Fri · 6:30 PM',
    pricePerPlayer: 8,
    spotsLeft: 3,
    spotsTotal: 10,
    needsPosition: 'ATT',
    needsSummary: '2 ATT',
    positionNeeds: [
      { group: 'GK', filled: 1, total: 1 },
      { group: 'DEF', filled: 2, total: 2 },
      { group: 'MID', filled: 2, total: 2 },
      { group: 'ATT', filled: 0, total: 2 },
    ],
    balance: 'Balanced',
    organizer: 'Mark Lang',
    players: roster.slice(2, 9),
    friendsPlaying: roster.filter((r) => r.isFriend).slice(0, 1),
    teamA: [{ group: 'GK', playerName: 'Ian' }, { group: 'DEF', playerName: 'Allan' }],
    teamB: [{ group: 'GK', playerName: 'Denis' }, { group: 'ATT' }],
  },
];

/** The single strongest recommendation for the Home hero. */
export const playTonight = matches[0];

export const venues: Venue[] = [
  {
    id: 'v1',
    name: 'Riverside Arena',
    area: 'Downtown',
    distanceKm: 1.2,
    rating: 4.8,
    reviews: 214,
    pricePerHour: 48,
    surface: 'Artificial turf',
    sizes: ['5-a-side', '7-a-side'],
    amenities: ['Artificial turf', 'Floodlights', 'Parking', 'Showers'],
    nextSlots: ['7:00 PM', '9:00 PM'],
    favorite: true,
  },
  {
    id: 'v2',
    name: 'The Cage',
    area: 'Eastside',
    distanceKm: 2.4,
    rating: 4.6,
    reviews: 132,
    pricePerHour: 40,
    surface: 'Indoor futsal',
    sizes: ['5-a-side'],
    amenities: ['Indoor futsal', 'Indoor', 'Bibs', 'Café'],
    nextSlots: ['7:00 PM', '9:00 PM'],
  },
  {
    id: 'v3',
    name: 'GreenPark Arena',
    area: 'Westlands',
    distanceKm: 3.2,
    rating: 4.7,
    reviews: 188,
    pricePerHour: 55,
    surface: 'Artificial turf',
    sizes: ['7-a-side', '11-a-side'],
    amenities: ['Artificial turf', 'Floodlights', 'Changing rooms', 'Café'],
    nextSlots: ['8:00 PM', '10:00 PM'],
  },
  {
    id: 'v4',
    name: 'Greenfield Park',
    area: 'Northside',
    distanceKm: 4.4,
    rating: 4.3,
    reviews: 61,
    pricePerHour: 45,
    surface: 'Natural grass',
    sizes: ['7-a-side', '11-a-side'],
    amenities: ['Natural grass', 'Parking', 'Changing rooms'],
    nextSlots: ['5:00 PM', '7:00 PM'],
  },
];

export const tournaments: Tournament[] = [
  {
    id: 't1',
    name: 'Summer Cup 2026',
    format: '7v7',
    prize: '$2,000',
    venueName: 'Riverside Arena',
    date: 'Aug 15',
    teamsJoined: 12,
    teamsMax: 16,
    entryFee: 120,
    status: 'Registering',
  },
  {
    id: 't2',
    name: 'Futsal Knockout',
    format: '5v5',
    prize: '$800',
    venueName: 'The Cage',
    date: 'Jul 20',
    teamsJoined: 20,
    teamsMax: 24,
    entryFee: 60,
    status: 'Registering',
  },
  {
    id: 't3',
    name: 'Corporate Shield',
    format: '7v7',
    prize: 'Trophy',
    venueName: 'Victory Turf',
    date: 'Sep 02',
    teamsJoined: 8,
    teamsMax: 8,
    entryFee: 150,
    status: 'Full',
  },
];

export const leagues: LeagueRow[] = [
  { id: 'l1', name: 'Westlands Premier', format: '7v7', matchday: 'Matchday 6', teams: 10, position: 3 },
  { id: 'l2', name: 'Downtown Futsal League', format: '5v5', matchday: 'Matchday 4', teams: 8 },
];

export const friendsPlaying: PlayerLite[] = roster.filter((r) => r.isFriend);

export function getMatch(id: string): Match | undefined {
  return matches.find((m) => m.id === id);
}
