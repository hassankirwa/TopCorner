/* eslint-disable no-console */
import {
  MatchStatus,
  MatchType,
  PositionGroup,
  PrismaClient,
  Role,
  SkillLevel,
  SkillMode,
  SurfaceType,
  TeamAssignmentMode,
  UserStatus,
} from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

const PASSWORD = 'Password123!';

const LEVEL_MIDPOINT: Record<SkillLevel, number> = {
  BEGINNER: 1.5,
  RECREATIONAL: 2.5,
  INTERMEDIATE: 3.5,
  ADVANCED: 4.5,
  COMPETITIVE: 5.5,
  ELITE: 6.0,
};

async function main() {
  const passwordHash = await argon2.hash(PASSWORD);

  // ── Venue owner
  const owner = await prisma.user.upsert({
    where: { email: 'owner@topcorner.test' },
    update: {},
    create: {
      email: 'owner@topcorner.test',
      phone: '+254700000001',
      passwordHash,
      status: UserStatus.ACTIVE,
      roles: [Role.PLAYER, Role.VENUE_OWNER],
      emailVerifiedAt: new Date(),
      profile: { create: { displayName: 'Venue Owner', city: 'Nairobi' } },
    },
  });

  // ── Players across skill bands
  const playerSpecs: {
    email: string;
    name: string;
    level: SkillLevel;
    position: PositionGroup;
    secondary?: PositionGroup[];
    lat: number;
    lng: number;
  }[] = [
    { email: 'wanjiku@topcorner.test', name: 'Wanjiku', level: 'BEGINNER', position: 'DEF', lat: -1.2921, lng: 36.8219 },
    { email: 'otieno@topcorner.test', name: 'Otieno', level: 'RECREATIONAL', position: 'MID', secondary: ['WING'], lat: -1.3, lng: 36.81 },
    { email: 'kamau@topcorner.test', name: 'Kamau', level: 'INTERMEDIATE', position: 'ATT', secondary: ['WING'], lat: -1.28, lng: 36.83 },
    { email: 'achieng@topcorner.test', name: 'Achieng', level: 'INTERMEDIATE', position: 'GK', lat: -1.31, lng: 36.8 },
    { email: 'mwangi@topcorner.test', name: 'Mwangi', level: 'ADVANCED', position: 'MID', secondary: ['DEF'], lat: -1.27, lng: 36.84 },
    { email: 'njeri@topcorner.test', name: 'Njeri', level: 'ADVANCED', position: 'WING', lat: -1.29, lng: 36.79 },
    { email: 'baraka@topcorner.test', name: 'Baraka', level: 'COMPETITIVE', position: 'ATT', lat: -1.3, lng: 36.82 },
    { email: 'zawadi@topcorner.test', name: 'Zawadi', level: 'ELITE', position: 'FLEX', lat: -1.26, lng: 36.8 },
  ];

  const players = [];
  for (const [i, spec] of playerSpecs.entries()) {
    const user = await prisma.user.upsert({
      where: { email: spec.email },
      update: {},
      create: {
        email: spec.email,
        phone: `+2547000001${String(i).padStart(2, '0')}`,
        passwordHash,
        status: UserStatus.ACTIVE,
        roles: [Role.PLAYER],
        emailVerifiedAt: new Date(),
        profile: {
          create: {
            displayName: spec.name,
            city: 'Nairobi',
            latitude: spec.lat,
            longitude: spec.lng,
            selfDeclaredLevel: spec.level,
            verifiedRating: LEVEL_MIDPOINT[spec.level],
            primaryPositionGroup: spec.position,
            secondaryPositionGroups: spec.secondary ?? [],
            preferredFormats: ['5v5', '7v7'],
            preferredDays: [2, 4, 6],
            preferredTimeRanges: [{ start: '17:00', end: '22:00' }],
          },
        },
      },
    });
    players.push(user);
  }
  const organizer = players[4]; // Mwangi organizes

  // ── Venues with pitches and availability rules
  const venueSpecs = [
    {
      name: 'Kasarani Sports Arena',
      city: 'Nairobi',
      lat: -1.2226,
      lng: 36.8912,
      phone: '+254720111222',
      email: 'bookings@kasaranisports.co.ke',
      website: 'https://kasaranisports.co.ke',
      instagram: 'https://instagram.com/kasaranisports',
    },
    {
      name: 'Ngong Road Greens',
      city: 'Nairobi',
      lat: -1.3003,
      lng: 36.7768,
      phone: '+254733444555',
      email: 'play@ngongroadgreens.co.ke',
      website: 'https://ngongroadgreens.co.ke',
      instagram: 'https://instagram.com/ngongroadgreens',
    },
    {
      name: 'South B Turf Park',
      city: 'Nairobi',
      lat: -1.3103,
      lng: 36.8355,
      phone: '+254711888999',
      email: 'hello@southbturf.co.ke',
      website: 'https://southbturf.co.ke',
      instagram: 'https://instagram.com/southbturf',
    },
  ];

  const venues = [];
  for (const spec of venueSpecs) {
    const slug = spec.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    let venue = await prisma.venue.findUnique({ where: { slug } });
    if (!venue) {
      venue = await prisma.venue.create({
        data: {
          ownerId: owner.id,
          name: spec.name,
          slug,
          city: spec.city,
          latitude: spec.lat,
          longitude: spec.lng,
          phone: spec.phone,
          email: spec.email,
          website: spec.website,
          instagram: spec.instagram,
          address: `${spec.name}, Nairobi`,
          status: 'ACTIVE',
          floodlights: true,
          toilets: true,
          showers: true,
          parkingAvailable: true,
          pitches: {
            create: [
              {
                name: 'Pitch 1',
                surfaceType: SurfaceType.ARTIFICIAL_TURF,
                formatSupported: ['5v5', '7v7'],
                capacity: 14,
                floodlit: true,
                basePrice: 3000,
                availabilityRules: {
                  create: [0, 1, 2, 3, 4, 5, 6].map((day) => ({
                    dayOfWeek: day,
                    startTime: '08:00',
                    endTime: '22:00',
                    slotDurationMinutes: 60,
                  })),
                },
              },
              {
                name: 'Pitch 2',
                surfaceType: SurfaceType.ARTIFICIAL_TURF,
                formatSupported: ['7v7', '11v11'],
                capacity: 22,
                floodlit: true,
                basePrice: 5000,
                availabilityRules: {
                  create: [5, 6].map((day) => ({
                    dayOfWeek: day,
                    startTime: '09:00',
                    endTime: '21:00',
                    slotDurationMinutes: 90,
                    priceOverride: 6500,
                  })),
                },
              },
            ],
          },
        },
      });
    }
    venues.push(venue);
  }

  // ── Matches: tonight casual (free), weekend balanced (paid), strict competitive
  const matchCount = await prisma.match.count();
  if (matchCount === 0) {
    const tonight = new Date();
    tonight.setHours(tonight.getHours() + 4, 0, 0, 0);

    const casual = await prisma.match.create({
      data: {
        organizerId: organizer.id,
        venueId: venues[0].id,
        name: 'Casual Kickabout Tonight',
        description: 'Friendly 7v7, all levels welcome',
        matchType: MatchType.CASUAL,
        format: '7v7',
        skillMode: SkillMode.OPEN,
        playerCapacity: 14,
        pricePerPlayer: 0,
        startAt: tonight,
        endAt: new Date(tonight.getTime() + 90 * 60_000),
        joinDeadline: tonight,
        status: MatchStatus.PUBLISHED,
        positionRequirements: {
          create: [
            { positionGroup: PositionGroup.GK, requiredCount: 2 },
            { positionGroup: PositionGroup.DEF, requiredCount: 4 },
            { positionGroup: PositionGroup.MID, requiredCount: 4 },
            { positionGroup: PositionGroup.ATT, requiredCount: 4 },
          ],
        },
      },
    });

    const weekend = new Date();
    weekend.setDate(weekend.getDate() + ((6 - weekend.getDay() + 7) % 7 || 7)); // next Saturday
    weekend.setHours(17, 0, 0, 0);

    await prisma.match.create({
      data: {
        organizerId: organizer.id,
        venueId: venues[1].id,
        name: 'Saturday Balanced 7v7',
        matchType: MatchType.BALANCED,
        format: '7v7',
        skillMode: SkillMode.RANGE_SOFT,
        minRating: 2.5,
        maxRating: 4.5,
        playerCapacity: 14,
        pricePerPlayer: 300,
        startAt: weekend,
        endAt: new Date(weekend.getTime() + 2 * 3_600_000),
        joinDeadline: new Date(weekend.getTime() - 3_600_000),
        status: MatchStatus.PUBLISHED,
      },
    });

    await prisma.match.create({
      data: {
        organizerId: players[6].id, // Baraka
        venueId: venues[2].id,
        name: 'Competitive Five-a-side',
        matchType: MatchType.COMPETITIVE,
        format: '5v5',
        skillMode: SkillMode.RANGE_STRICT,
        minRating: 4.5,
        maxRating: 6.5,
        playerCapacity: 10,
        pricePerPlayer: 500,
        startAt: new Date(weekend.getTime() + 24 * 3_600_000),
        endAt: new Date(weekend.getTime() + 26 * 3_600_000),
        joinDeadline: new Date(weekend.getTime() + 23 * 3_600_000),
        status: MatchStatus.PUBLISHED,
      },
    });

    console.log(`Seeded match "${casual.name}" and 2 more`);
  }

  // ── Position slots for every match + a richer, always-refreshed set of games
  const slotsFor = (format: string) => {
    if (format === '5v5') {
      return [
        { positionGroup: PositionGroup.GK, requiredCount: 2 },
        { positionGroup: PositionGroup.DEF, requiredCount: 4 },
        { positionGroup: PositionGroup.MID, requiredCount: 2 },
        { positionGroup: PositionGroup.ATT, requiredCount: 2 },
      ];
    }
    if (format === '11v11') {
      return [
        { positionGroup: PositionGroup.GK, requiredCount: 2 },
        { positionGroup: PositionGroup.DEF, requiredCount: 8 },
        { positionGroup: PositionGroup.MID, requiredCount: 8 },
        { positionGroup: PositionGroup.ATT, requiredCount: 4 },
      ];
    }
    return [
      { positionGroup: PositionGroup.GK, requiredCount: 2 },
      { positionGroup: PositionGroup.DEF, requiredCount: 6 },
      { positionGroup: PositionGroup.MID, requiredCount: 4 },
      { positionGroup: PositionGroup.ATT, requiredCount: 2 },
    ];
  };

  // Backfill: give any existing match without slots a position breakdown so the
  // pick-your-position flow works everywhere.
  const bareMatches = await prisma.match.findMany({
    where: { positionRequirements: { none: {} } },
    select: { id: true, format: true },
  });
  for (const m of bareMatches) {
    await prisma.matchPositionRequirement.createMany({
      data: slotsFor(m.format).map((r) => ({ matchId: m.id, ...r })),
    });
  }

  const at = (days: number, hour: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(hour, 0, 0, 0);
    return d;
  };

  const extraMatches: {
    name: string;
    org: string;
    venue: number;
    format: string;
    type: MatchType;
    skill: SkillMode;
    price: number;
    cap: number;
    team?: TeamAssignmentMode;
    minRating?: number;
    maxRating?: number;
    days: number;
    hour: number;
  }[] = [
    { name: 'Tuesday 5v5 Kickabout', org: players[0].id, venue: 0, format: '5v5', type: MatchType.CASUAL, skill: SkillMode.OPEN, price: 300, cap: 10, team: TeamAssignmentMode.AUTO_BALANCE, days: 1, hour: 19 },
    { name: 'Midweek Beginner 7s', org: players[2].id, venue: 1, format: '7v7', type: MatchType.CASUAL, skill: SkillMode.BEGINNER_FRIENDLY, price: 250, cap: 14, days: 2, hour: 18 },
    { name: 'Downtown Lunch 5s', org: players[3].id, venue: 2, format: '5v5', type: MatchType.CASUAL, skill: SkillMode.OPEN, price: 0, cap: 10, days: 1, hour: 13 },
    { name: 'Sunday League Prep', org: players[5].id, venue: 0, format: '7v7', type: MatchType.BALANCED, skill: SkillMode.BALANCED, price: 400, cap: 14, team: TeamAssignmentMode.AUTO_BALANCE, days: 3, hour: 16 },
    { name: 'Friday Night 11s', org: players[1].id, venue: 1, format: '11v11', type: MatchType.CASUAL, skill: SkillMode.RANGE_SOFT, price: 200, cap: 22, minRating: 2, maxRating: 5, days: 4, hour: 20 },
    { name: 'Kasarani Casual 7s', org: players[7].id, venue: 0, format: '7v7', type: MatchType.CASUAL, skill: SkillMode.OPEN, price: 150, cap: 14, days: 5, hour: 17 },
    { name: 'Corporate 7v7 Warmup', org: organizer.id, venue: 2, format: '7v7', type: MatchType.COMPETITIVE, skill: SkillMode.ORGANIZER_APPROVAL, price: 500, cap: 14, days: 6, hour: 18 },
    { name: 'Elite 5s Showdown', org: players[6].id, venue: 1, format: '5v5', type: MatchType.COMPETITIVE, skill: SkillMode.COMPETITIVE, price: 800, cap: 10, minRating: 4.5, maxRating: 6.5, days: 7, hour: 19 },
  ];

  let created = 0;
  for (const s of extraMatches) {
    if (await prisma.match.findFirst({ where: { name: s.name } })) continue;
    const start = at(s.days, s.hour);
    await prisma.match.create({
      data: {
        organizerId: s.org,
        venueId: venues[s.venue].id,
        name: s.name,
        matchType: s.type,
        format: s.format,
        skillMode: s.skill,
        minRating: s.minRating,
        maxRating: s.maxRating,
        teamAssignmentMode: s.team ?? TeamAssignmentMode.NONE,
        playerCapacity: s.cap,
        pricePerPlayer: s.price,
        startAt: start,
        endAt: new Date(start.getTime() + 90 * 60_000),
        joinDeadline: start,
        status: MatchStatus.PUBLISHED,
        positionRequirements: { create: slotsFor(s.format) },
      },
    });
    created += 1;
  }
  console.log(`Backfilled slots on ${bareMatches.length} match(es); seeded ${created} more game(s)`);

  // ── Referee
  await prisma.user.upsert({
    where: { email: 'referee@topcorner.test' },
    update: { roles: [Role.PLAYER, Role.REFEREE] },
    create: {
      email: 'referee@topcorner.test',
      phone: '+254700000002',
      passwordHash,
      status: UserStatus.ACTIVE,
      roles: [Role.PLAYER, Role.REFEREE],
      emailVerifiedAt: new Date(),
      profile: { create: { displayName: 'Ref Kiplagat', city: 'Nairobi' } },
    },
  });

  // ── Platform admin (web admin panel login)
  await prisma.user.upsert({
    where: { email: 'admin@topcorner.test' },
    update: { roles: [Role.PLAYER, Role.PLATFORM_ADMIN] },
    create: {
      email: 'admin@topcorner.test',
      phone: '+254700000003',
      passwordHash,
      status: UserStatus.ACTIVE,
      roles: [Role.PLAYER, Role.PLATFORM_ADMIN],
      emailVerifiedAt: new Date(),
      profile: { create: { displayName: 'Platform Admin', city: 'Nairobi' } },
    },
  });

  // ── Demo team owned by Mwangi with a few players
  const teamCount = await prisma.team.count();
  if (teamCount === 0) {
    await prisma.team.create({
      data: {
        ownerId: organizer.id,
        name: 'Nairobi Rovers',
        city: 'Nairobi',
        members: {
          create: [
            { playerId: organizer.id, role: 'OWNER', status: 'ACTIVE', joinedAt: new Date(), shirtNumber: 8 },
            { playerId: players[2].id, role: 'PLAYER', status: 'ACTIVE', joinedAt: new Date(), shirtNumber: 9 },
            { playerId: players[3].id, role: 'PLAYER', status: 'ACTIVE', joinedAt: new Date(), shirtNumber: 1 },
            { playerId: players[5].id, role: 'CAPTAIN', status: 'ACTIVE', joinedAt: new Date(), shirtNumber: 7 },
          ],
        },
      },
    });
  }

  console.log('Seed complete:');
  console.log('  referee:      referee@topcorner.test');
  console.log(`  venue owner:  owner@topcorner.test / ${PASSWORD}`);
  console.log(`  players:      ${playerSpecs.map((p) => p.email).join(', ')}`);
  console.log(`  password:     ${PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
