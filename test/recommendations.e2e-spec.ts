import { INestApplication } from '@nestjs/common';
import { MatchStatus, PositionGroup, SkillMode } from '@prisma/client';
import request from 'supertest';
import {
  createTestApp,
  createUserDirect,
  createVenueWithPitch,
  prisma,
  registerAndLogin,
  resetDatabase,
  tomorrowAt,
} from './utils';

describe('Recommendations & home', () => {
  let app: INestApplication;
  let accessToken: string;

  beforeAll(async () => {
    app = await createTestApp();
    await resetDatabase();

    const organizer = await createUserDirect({ primaryPositionGroup: PositionGroup.MID });
    const venue = await createVenueWithPitch(organizer.id);

    // A match needing the player's primary position (should rank high)
    await prisma.match.create({
      data: {
        organizerId: organizer.id,
        venueId: venue.id,
        name: 'Needs Midfielders',
        format: '7v7',
        playerCapacity: 14,
        startAt: tomorrowAt(18),
        endAt: tomorrowAt(19),
        joinDeadline: tomorrowAt(18),
        status: MatchStatus.PUBLISHED,
        positionRequirements: {
          create: [{ positionGroup: PositionGroup.MID, requiredCount: 4 }],
        },
      },
    });
    // A strict high-skill match the player can't enter (filtered out)
    await prisma.match.create({
      data: {
        organizerId: organizer.id,
        venueId: venue.id,
        name: 'Elite Only',
        format: '5v5',
        skillMode: SkillMode.RANGE_STRICT,
        minRating: 5.5,
        maxRating: 7,
        playerCapacity: 10,
        startAt: tomorrowAt(20),
        endAt: tomorrowAt(21),
        joinDeadline: tomorrowAt(20),
        status: MatchStatus.PUBLISHED,
      },
    });

    ({ accessToken } = await registerAndLogin(app, {
      profile: {
        primaryPositionGroup: PositionGroup.MID,
        verifiedRating: 3.5,
        latitude: -1.29,
        longitude: 36.82,
      },
    }));
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('recommends compatible matches and filters strict out-of-range ones', async () => {
    const res = await request(app.getHttpServer())
      .get('/matches/recommended')
      .set('authorization', `Bearer ${accessToken}`)
      .expect(200);
    const names = res.body.map((m: { name: string }) => m.name);
    expect(names).toContain('Needs Midfielders');
    expect(names).not.toContain('Elite Only');
    expect(res.body[0].recommendationScore).toBeGreaterThan(0);
    expect(res.body[0].openPositions).toContain('MID');
  });

  it('serves the aggregated home payload', async () => {
    const res = await request(app.getHttpServer())
      .get('/home')
      .set('authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(res.body).toHaveProperty('playTonight');
    expect(res.body).toHaveProperty('recommended');
    expect(res.body).toHaveProperty('upcomingMatches');
    expect(res.body).toHaveProperty('favoriteVenues');
  });

  it('play-tonight returns null or a joinable match starting today', async () => {
    const res = await request(app.getHttpServer())
      .get('/home/play-tonight')
      .set('authorization', `Bearer ${accessToken}`)
      .expect(200);
    // Fixture matches start tomorrow, so tonight should be empty
    expect(res.body === null || Object.keys(res.body).length === 0).toBe(true);
  });
});
