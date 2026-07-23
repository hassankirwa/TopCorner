import { INestApplication } from '@nestjs/common';
import {
  AttendanceStatus,
  JoinStatus,
  MatchStatus,
  PositionGroup,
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

describe('Ratings & MVP', () => {
  let app: INestApplication;
  let organizerToken: string;
  let matchId: string;
  let players: { userId: string; accessToken: string }[];
  let outsider: { userId: string; accessToken: string };

  beforeAll(async () => {
    app = await createTestApp();
    await resetDatabase();

    const organizer = await createUserDirect({ primaryPositionGroup: PositionGroup.MID });
    organizerToken = await loginDirect(app, organizer.email!);
    const venue = await createVenueWithPitch(organizer.id);

    const match = await prisma.match.create({
      data: {
        organizerId: organizer.id,
        venueId: venue.id,
        name: 'Ratings Match',
        format: '5v5',
        playerCapacity: 10,
        startAt: new Date(Date.now() - 2 * 3_600_000),
        endAt: new Date(Date.now() - 3_600_000),
        status: MatchStatus.COMPLETED,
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
          attendanceStatus: AttendanceStatus.PRESENT,
          assignedTeam: i % 2 === 0 ? 'A' : 'B',
        },
      });
    }
    outsider = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.MID },
    });
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('enforces rating rules: attendance, no self-rating, one per pair', async () => {
    // Outsider cannot rate
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/ratings`)
      .set('authorization', `Bearer ${outsider.accessToken}`)
      .send({
        ratings: [
          {
            ratedPlayerId: players[0].userId,
            skillScore: 4,
            teamworkScore: 4,
            sportsmanshipScore: 5,
            wouldPlayAgain: true,
          },
        ],
      })
      .expect(403);

    // Self-rating rejected
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/ratings`)
      .set('authorization', `Bearer ${players[0].accessToken}`)
      .send({
        ratings: [
          {
            ratedPlayerId: players[0].userId,
            skillScore: 5,
            teamworkScore: 5,
            sportsmanshipScore: 5,
            wouldPlayAgain: true,
          },
        ],
      })
      .expect(400);

    // Valid batch from player 1 rating players 0 and 2 highly
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/ratings`)
      .set('authorization', `Bearer ${players[1].accessToken}`)
      .send({
        ratings: [0, 2].map((i) => ({
          ratedPlayerId: players[i].userId,
          skillScore: 5,
          teamworkScore: 5,
          sportsmanshipScore: 5,
          wouldPlayAgain: true,
        })),
      })
      .expect(200);

    // Duplicate pair rejected
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/ratings`)
      .set('authorization', `Bearer ${players[1].accessToken}`)
      .send({
        ratings: [
          {
            ratedPlayerId: players[0].userId,
            skillScore: 1,
            teamworkScore: 1,
            sportsmanshipScore: 1,
            wouldPlayAgain: false,
          },
        ],
      })
      .expect(409);
  });

  it('enforces MVP vote rules and records votes', async () => {
    // Self-vote rejected
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/mvp-vote`)
      .set('authorization', `Bearer ${players[0].accessToken}`)
      .send({ nomineePlayerId: players[0].userId })
      .expect(400);

    // Outsider cannot vote
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/mvp-vote`)
      .set('authorization', `Bearer ${outsider.accessToken}`)
      .send({ nomineePlayerId: players[0].userId })
      .expect(403);

    // Three votes: two for player0, one for player1
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/mvp-vote`)
      .set('authorization', `Bearer ${players[1].accessToken}`)
      .send({ nomineePlayerId: players[0].userId })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/mvp-vote`)
      .set('authorization', `Bearer ${players[2].accessToken}`)
      .send({ nomineePlayerId: players[0].userId })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/mvp-vote`)
      .set('authorization', `Bearer ${players[0].accessToken}`)
      .send({ nomineePlayerId: players[1].userId })
      .expect(200);

    // Double vote rejected
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/mvp-vote`)
      .set('authorization', `Bearer ${players[1].accessToken}`)
      .send({ nomineePlayerId: players[2].userId })
      .expect(409);

    // Results pending until the score locks
    const pending = await request(app.getHttpServer()).get(`/matches/${matchId}/mvp`).expect(200);
    expect(pending.body.closed).toBe(false);
  });

  it('locks the score → tallies MVP and applies verified-rating updates', async () => {
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/score`)
      .set('authorization', `Bearer ${organizerToken}`)
      .send({ teamAScore: 2, teamBScore: 0 })
      .expect(200);

    // Majority of the 4 attended: 3 confirmations
    for (const p of players.slice(0, 3)) {
      await request(app.getHttpServer())
        .post(`/matches/${matchId}/confirm-score`)
        .set('authorization', `Bearer ${p.accessToken}`)
        .send({ confirm: true })
        .expect(200);
    }

    // MVP tally + rating updates run via the outbox relay — poll
    let mvp: string[] = [];
    for (let i = 0; i < 30 && mvp.length === 0; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const match = await prisma.match.findUniqueOrThrow({ where: { id: matchId } });
      mvp = match.mvpPlayerIds;
    }
    expect(mvp).toEqual([players[0].userId]);

    const results = await request(app.getHttpServer()).get(`/matches/${matchId}/mvp`).expect(200);
    expect(results.body.closed).toBe(true);
    expect(results.body.shared).toBe(false);
    expect(results.body.winners[0].userId).toBe(players[0].userId);

    // Player 0: peer skill 5s + won → rating should have moved up from 3.0
    let rating = 3.0;
    for (let i = 0; i < 20 && rating === 3.0; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const profile = await prisma.playerProfile.findUniqueOrThrow({
        where: { userId: players[0].userId },
      });
      rating = profile.verifiedRating ?? 3.0;
    }
    expect(rating).toBeGreaterThan(3.0);

    // Player 3 (lost, no peer ratings): small downward drift
    const loser = await prisma.playerProfile.findUniqueOrThrow({
      where: { userId: players[3].userId },
    });
    expect(loser.verifiedRating).toBeLessThan(3.0);
  });

  it('serves aggregated player stats', async () => {
    const res = await request(app.getHttpServer())
      .get(`/players/${players[0].userId}/stats`)
      .set('authorization', `Bearer ${players[0].accessToken}`)
      .expect(200);
    expect(res.body.matchesPlayed).toBe(1);
    expect(res.body.wins).toBe(1);
    expect(res.body.winRate).toBe(1);
    expect(res.body.mvpAwards).toBe(1);
    expect(res.body.currentForm).toBe('W');
    expect(res.body.wouldPlayAgainPercent).toBe(100);
  });
});
