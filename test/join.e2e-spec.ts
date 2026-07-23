import { INestApplication } from '@nestjs/common';
import {
  JoinStatus,
  MatchStatus,
  PositionGroup,
  PositionMode,
  SkillMode,
} from '@prisma/client';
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

describe('Join workflow', () => {
  let app: INestApplication;
  let organizerId: string;
  let venueId: string;

  beforeAll(async () => {
    app = await createTestApp();
    await resetDatabase();
    const organizer = await createUserDirect({ primaryPositionGroup: PositionGroup.MID });
    organizerId = organizer.id;
    const venue = await createVenueWithPitch(organizerId);
    venueId = venue.id;
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  function createMatch(overrides: Record<string, unknown> = {}) {
    return prisma.match.create({
      data: {
        organizerId,
        venueId,
        name: `Match ${Date.now()}`,
        format: '7v7',
        playerCapacity: 14,
        startAt: tomorrowAt(18),
        endAt: tomorrowAt(19),
        joinDeadline: tomorrowAt(18),
        status: MatchStatus.PUBLISHED,
        ...overrides,
      },
    });
  }

  async function joiner(profile: Record<string, unknown>) {
    return registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.MID, verifiedRating: 3.5, ...profile },
    });
  }

  it('approves into the primary position slot', async () => {
    const match = await createMatch({
      positionRequirements: {
        create: [
          { positionGroup: PositionGroup.MID, requiredCount: 4 },
          { positionGroup: PositionGroup.GK, requiredCount: 2 },
        ],
      },
    });
    const { accessToken } = await joiner({});
    const res = await request(app.getHttpServer())
      .post(`/matches/${match.id}/join`)
      .set('authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(res.body.result).toBe('APPROVED_PRIMARY');
    expect(res.body.assignedPositionGroup).toBe('MID');
  });

  it('falls back to a secondary position, then FLEX — never auto-assigns GK', async () => {
    const match = await createMatch({
      positionRequirements: {
        create: [
          { positionGroup: PositionGroup.DEF, requiredCount: 1 },
          { positionGroup: PositionGroup.GK, requiredCount: 1 },
        ],
      },
    });
    const secondary = await joiner({
      primaryPositionGroup: PositionGroup.MID,
      secondaryPositionGroups: [PositionGroup.DEF],
    });
    const res1 = await request(app.getHttpServer())
      .post(`/matches/${match.id}/join`)
      .set('authorization', `Bearer ${secondary.accessToken}`)
      .expect(200);
    expect(res1.body.result).toBe('APPROVED_SECONDARY');
    expect(res1.body.assignedPositionGroup).toBe('DEF');

    // Next MID player: DEF slot now full, only GK left → flex cannot take GK,
    // match is non-strict so they join unassigned-style via ANY
    const flex = await joiner({ primaryPositionGroup: PositionGroup.MID });
    const res2 = await request(app.getHttpServer())
      .post(`/matches/${match.id}/join`)
      .set('authorization', `Bearer ${flex.accessToken}`)
      .expect(200);
    expect(res2.body.result).toBe('APPROVED_OPEN');
    expect(res2.body.assignedPositionGroup).not.toBe('GK');
  });

  it('rejects on position in STRICT mode when no matching slot is open', async () => {
    const match = await createMatch({
      positionMode: PositionMode.STRICT,
      positionRequirements: {
        create: [{ positionGroup: PositionGroup.GK, requiredCount: 2, strict: true }],
      },
    });
    const { accessToken } = await joiner({ positionFlexibility: false });
    const res = await request(app.getHttpServer())
      .post(`/matches/${match.id}/join`)
      .set('authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(res.body.result).toBe('REJECTED_POSITION');
  });

  it('enforces RANGE_STRICT skill limits', async () => {
    const match = await createMatch({
      skillMode: SkillMode.RANGE_STRICT,
      minRating: 4.5,
      maxRating: 6.5,
    });
    const low = await joiner({ verifiedRating: 2.0 });
    const res = await request(app.getHttpServer())
      .post(`/matches/${match.id}/join`)
      .set('authorization', `Bearer ${low.accessToken}`)
      .expect(200);
    expect(res.body.result).toBe('REJECTED_SKILL');

    const high = await joiner({ verifiedRating: 5.0 });
    const ok = await request(app.getHttpServer())
      .post(`/matches/${match.id}/join`)
      .set('authorization', `Bearer ${high.accessToken}`)
      .expect(200);
    expect(ok.body.result).toMatch(/^APPROVED/);
  });

  it('allows out-of-range joins with a warning in RANGE_SOFT', async () => {
    const match = await createMatch({
      skillMode: SkillMode.RANGE_SOFT,
      minRating: 4.0,
      maxRating: 6.0,
    });
    const { accessToken } = await joiner({ verifiedRating: 2.0 });
    const res = await request(app.getHttpServer())
      .post(`/matches/${match.id}/join`)
      .set('authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(res.body.result).toMatch(/^APPROVED/);
    expect(res.body.warnings.length).toBeGreaterThan(0);
  });

  it('routes ORGANIZER_APPROVAL joins to a pending request the organizer can approve', async () => {
    const match = await createMatch({ skillMode: SkillMode.ORGANIZER_APPROVAL });
    const player = await joiner({});
    const res = await request(app.getHttpServer())
      .post(`/matches/${match.id}/join`)
      .set('authorization', `Bearer ${player.accessToken}`)
      .expect(200);
    expect(res.body.result).toBe('PENDING_ORGANIZER');

    // Organizer approves through the API
    const organizerLogin = await prisma.user.findUniqueOrThrow({ where: { id: organizerId } });
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: organizerLogin.email, password: 'Password123!' })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/matches/${match.id}/participants/${player.userId}/approve`)
      .set('authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);

    const participant = await prisma.matchParticipant.findUniqueOrThrow({
      where: { matchId_playerId: { matchId: match.id, playerId: player.userId } },
    });
    expect(participant.joinStatus).toBe(JoinStatus.APPROVED);
  });

  it('waitlists when full, promotes when someone leaves', async () => {
    const match = await createMatch({ playerCapacity: 2 });
    const p1 = await joiner({});
    const p2 = await joiner({});
    const p3 = await joiner({});

    for (const p of [p1, p2]) {
      const r = await request(app.getHttpServer())
        .post(`/matches/${match.id}/join`)
        .set('authorization', `Bearer ${p.accessToken}`)
        .expect(200);
      expect(r.body.result).toMatch(/^APPROVED/);
    }
    const wait = await request(app.getHttpServer())
      .post(`/matches/${match.id}/join`)
      .set('authorization', `Bearer ${p3.accessToken}`)
      .expect(200);
    expect(wait.body.result).toBe('WAITLISTED');
    expect(wait.body.waitlistPosition).toBe(1);

    const full = await prisma.match.findUniqueOrThrow({ where: { id: match.id } });
    expect(full.status).toBe(MatchStatus.FULL);

    await request(app.getHttpServer())
      .post(`/matches/${match.id}/leave`)
      .set('authorization', `Bearer ${p1.accessToken}`)
      .expect(200);

    // Promotion runs via BullMQ — poll for up to 10s
    let promoted = false;
    for (let i = 0; i < 20 && !promoted; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const participant = await prisma.matchParticipant.findUniqueOrThrow({
        where: { matchId_playerId: { matchId: match.id, playerId: p3.userId } },
      });
      promoted = participant.joinStatus === JoinStatus.APPROVED;
    }
    expect(promoted).toBe(true);
  });

  it('handles concurrent joins for the last seat — one approved, one waitlisted', async () => {
    const match = await createMatch({ playerCapacity: 1 });
    const a = await joiner({});
    const b = await joiner({});
    const [r1, r2] = await Promise.all([
      request(app.getHttpServer())
        .post(`/matches/${match.id}/join`)
        .set('authorization', `Bearer ${a.accessToken}`),
      request(app.getHttpServer())
        .post(`/matches/${match.id}/join`)
        .set('authorization', `Bearer ${b.accessToken}`),
    ]);
    const results = [r1.body.result, r2.body.result].sort();
    expect(results.filter((r) => r.startsWith('APPROVED')).length).toBe(1);
    expect(results.filter((r) => r === 'WAITLISTED').length).toBe(1);
  });
});
