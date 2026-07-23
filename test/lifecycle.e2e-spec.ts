import { INestApplication } from '@nestjs/common';
import {
  AttendanceStatus,
  JoinStatus,
  MatchStatus,
  PositionGroup,
  ScoreStatus,
} from '@prisma/client';
import request from 'supertest';
import {
  createTestApp,
  createUserDirect,
  createVenueWithPitch,
  prisma,
  registerAndLogin,
  resetDatabase,
} from './utils';

async function loginDirect(app: INestApplication, email: string): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ identifier: email, password: 'Password123!' })
    .expect(200);
  return res.body.accessToken as string;
}

describe('Match lifecycle: check-in → complete → score → lock → goals → reliability', () => {
  let app: INestApplication;
  let organizerToken: string;
  let organizerId: string;
  let matchId: string;
  let venueLat: number;
  let venueLng: number;
  let players: { userId: string; accessToken: string }[];

  beforeAll(async () => {
    app = await createTestApp();
    await resetDatabase();

    const organizer = await createUserDirect({ primaryPositionGroup: PositionGroup.MID });
    organizerId = organizer.id;
    organizerToken = await loginDirect(app, organizer.email!);
    const venue = await createVenueWithPitch(organizerId);
    venueLat = venue.latitude;
    venueLng = venue.longitude;

    // Match kicked off 5 minutes ago — check-in window open, completion allowed
    const match = await prisma.match.create({
      data: {
        organizerId,
        venueId: venue.id,
        name: 'Lifecycle Match',
        format: '5v5',
        playerCapacity: 10,
        startAt: new Date(Date.now() - 5 * 60_000),
        endAt: new Date(Date.now() + 55 * 60_000),
        checkinOpenAt: new Date(Date.now() - 50 * 60_000),
        status: MatchStatus.FULL,
      },
    });
    matchId = match.id;

    players = [];
    for (let i = 0; i < 4; i++) {
      const p = await registerAndLogin(app, {
        profile: { primaryPositionGroup: PositionGroup.MID, verifiedRating: 3.0 },
      });
      players.push(p);
      await prisma.matchParticipant.create({
        data: {
          matchId,
          playerId: p.userId,
          joinStatus: JoinStatus.APPROVED,
          assignedTeam: i % 2 === 0 ? 'A' : 'B',
        },
      });
    }
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('checks a player in via a signed QR token', async () => {
    const qr = await request(app.getHttpServer())
      .get(`/matches/${matchId}/qr`)
      .set('authorization', `Bearer ${organizerToken}`)
      .expect(200);
    expect(qr.body.token).toContain(matchId);

    const res = await request(app.getHttpServer())
      .post(`/matches/${matchId}/check-in`)
      .set('authorization', `Bearer ${players[0].accessToken}`)
      .send({ method: 'QR', qrToken: qr.body.token })
      .expect(200);
    // Kickoff already passed → LATE within the grace window
    expect(res.body.attendanceStatus).toBe(AttendanceStatus.LATE);
  });

  it('rejects a tampered QR token', async () => {
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/check-in`)
      .set('authorization', `Bearer ${players[1].accessToken}`)
      .send({ method: 'QR', qrToken: `${matchId}.9999999999.forged` })
      .expect(400);
  });

  it('checks in via GPS near the venue, rejects far away', async () => {
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/check-in`)
      .set('authorization', `Bearer ${players[1].accessToken}`)
      .send({ method: 'GPS', latitude: venueLat + 0.5, longitude: venueLng })
      .expect(400);

    const res = await request(app.getHttpServer())
      .post(`/matches/${matchId}/check-in`)
      .set('authorization', `Bearer ${players[1].accessToken}`)
      .send({ method: 'GPS', latitude: venueLat + 0.001, longitude: venueLng })
      .expect(200);
    expect(res.body.checkedInAt).toBeDefined();
  });

  it('lets the organizer confirm a check-in manually', async () => {
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/participants/${players[2].userId}/check-in`)
      .set('authorization', `Bearer ${organizerToken}`)
      .expect(200);
  });

  it('completes the match (organizer only)', async () => {
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/complete`)
      .set('authorization', `Bearer ${players[0].accessToken}`)
      .send({ outcome: 'COMPLETED' })
      .expect(403);

    const res = await request(app.getHttpServer())
      .post(`/matches/${matchId}/complete`)
      .set('authorization', `Bearer ${organizerToken}`)
      .send({ outcome: 'COMPLETED' })
      .expect(200);
    expect(res.body.status).toBe(MatchStatus.COMPLETED);
  });

  it('confirms attendance — marks the absent player NO_SHOW', async () => {
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/attendance`)
      .set('authorization', `Bearer ${organizerToken}`)
      .send({ entries: [{ playerId: players[3].userId, status: 'NO_SHOW' }] })
      .expect(200);
    const participant = await prisma.matchParticipant.findUniqueOrThrow({
      where: { matchId_playerId: { matchId, playerId: players[3].userId } },
    });
    expect(participant.attendanceStatus).toBe(AttendanceStatus.NO_SHOW);
  });

  it('submits a score and locks it by majority confirmation', async () => {
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/score`)
      .set('authorization', `Bearer ${organizerToken}`)
      .send({ teamAScore: 3, teamBScore: 1 })
      .expect(200);

    // No-show player cannot confirm
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/confirm-score`)
      .set('authorization', `Bearer ${players[3].accessToken}`)
      .send({ confirm: true })
      .expect(403);

    // 3 attended (players 0–2): two confirmations pass majority → LOCKED
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/confirm-score`)
      .set('authorization', `Bearer ${players[0].accessToken}`)
      .send({ confirm: true })
      .expect(200);
    const second = await request(app.getHttpServer())
      .post(`/matches/${matchId}/confirm-score`)
      .set('authorization', `Bearer ${players[1].accessToken}`)
      .send({ confirm: true })
      .expect(200);
    expect(second.body.status).toBe(ScoreStatus.LOCKED);

    // Score can no longer be changed
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/score`)
      .set('authorization', `Bearer ${organizerToken}`)
      .send({ teamAScore: 5, teamBScore: 5 })
      .expect(400);
  });

  it('keeps goal totals unpublished until they reconcile with the score', async () => {
    // 2 of 3 team-A goals recorded → not reconciled
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/goals`)
      .set('authorization', `Bearer ${organizerToken}`)
      .send({ playerId: players[0].userId, team: 'A', count: 2 })
      .expect(200);
    let goals = await request(app.getHttpServer()).get(`/matches/${matchId}/goals`).expect(200);
    expect(goals.body.reconciled).toBe(false);
    expect(goals.body.goals).toHaveLength(0);

    // Remaining goals recorded → sums match 3–1 → published
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/goals`)
      .set('authorization', `Bearer ${organizerToken}`)
      .send({ playerId: players[2].userId, team: 'A', count: 1 })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/goals`)
      .set('authorization', `Bearer ${organizerToken}`)
      .send({ playerId: players[1].userId, team: 'B', count: 1 })
      .expect(200);
    goals = await request(app.getHttpServer()).get(`/matches/${matchId}/goals`).expect(200);
    expect(goals.body.reconciled).toBe(true);
    expect(goals.body.goals).toHaveLength(3);
  });

  it('recalculates reliability — no-show is penalized, attendance is not', async () => {
    // RECALC_RELIABILITY jobs were queued on completion; poll for results
    let noShowStat = null;
    for (let i = 0; i < 30 && !noShowStat; i++) {
      await new Promise((r) => setTimeout(r, 500));
      noShowStat = await prisma.reliabilityStat.findUnique({
        where: { playerId: players[3].userId },
      });
      if (noShowStat && noShowStat.noShowCount === 0) {
        noShowStat = null; // attendance-confirm recalc not processed yet
      }
    }
    expect(noShowStat).not.toBeNull();
    expect(noShowStat!.noShowCount).toBe(1);
    expect(noShowStat!.reliabilityScore).toBeLessThanOrEqual(85);

    const attendedStat = await prisma.reliabilityStat.findUnique({
      where: { playerId: players[0].userId },
    });
    expect(attendedStat).not.toBeNull();
    expect(attendedStat!.reliabilityScore).toBeGreaterThanOrEqual(98); // late −2 + streak bonus
  });
});
