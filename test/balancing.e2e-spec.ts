import { INestApplication } from '@nestjs/common';
import { JoinStatus, MatchStatus, PositionGroup, RatingConfidence } from '@prisma/client';
import request from 'supertest';
import {
  createTestApp,
  createUserDirect,
  createVenueWithPitch,
  prisma,
  resetDatabase,
  tomorrowAt,
} from './utils';
import { balanceTeams } from '../src/modules/team-balancing/balance-algorithm';

async function loginDirect(app: INestApplication, email: string): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ identifier: email, password: 'Password123!' })
    .expect(200);
  return res.body.accessToken as string;
}

describe('Team balancing', () => {
  let app: INestApplication;
  let organizerToken: string;
  let matchId: string;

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
        name: 'Balancing Match',
        format: '5v5',
        playerCapacity: 10,
        startAt: tomorrowAt(18),
        endAt: tomorrowAt(19),
        status: MatchStatus.FULL,
      },
    });
    matchId = match.id;

    const specs: { rating: number; position: PositionGroup }[] = [
      { rating: 5.5, position: PositionGroup.ATT },
      { rating: 5.2, position: PositionGroup.MID },
      { rating: 4.0, position: PositionGroup.GK },
      { rating: 3.9, position: PositionGroup.GK },
      { rating: 3.5, position: PositionGroup.DEF },
      { rating: 3.2, position: PositionGroup.DEF },
      { rating: 2.5, position: PositionGroup.WING },
      { rating: 1.8, position: PositionGroup.MID },
    ];
    for (const spec of specs) {
      const user = await createUserDirect({
        primaryPositionGroup: spec.position,
        verifiedRating: spec.rating,
        ratingConfidence: RatingConfidence.MEDIUM,
      });
      await prisma.matchParticipant.create({
        data: {
          matchId,
          playerId: user.id,
          joinStatus: JoinStatus.APPROVED,
          assignedPositionGroup: spec.position,
        },
      });
    }
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('previews balanced teams: small difference, goalkeepers split', async () => {
    const res = await request(app.getHttpServer())
      .get(`/matches/${matchId}/team-balance`)
      .set('authorization', `Bearer ${organizerToken}`)
      .expect(200);

    expect(res.body.teams).toHaveLength(2);
    expect(res.body.teams[0].players.length).toBe(4);
    expect(res.body.teams[1].players.length).toBe(4);
    expect(res.body.difference).toBeLessThan(0.6);

    const gkCount = (team: { players: { position: string }[] }) =>
      team.players.filter((p) => p.position === 'GK').length;
    expect(gkCount(res.body.teams[0])).toBe(1);
    expect(gkCount(res.body.teams[1])).toBe(1);

    // Preview must not persist assignments
    const assigned = await prisma.matchParticipant.count({
      where: { matchId, assignedTeam: { not: null } },
    });
    expect(assigned).toBe(0);
  });

  it('applies assignments on rebalance (organizer only)', async () => {
    const outsider = await createUserDirect({});
    const outsiderToken = await loginDirect(app, outsider.email!);
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/rebalance`)
      .set('authorization', `Bearer ${outsiderToken}`)
      .expect(403);

    const res = await request(app.getHttpServer())
      .post(`/matches/${matchId}/rebalance`)
      .set('authorization', `Bearer ${organizerToken}`)
      .expect(200);
    expect(['GOOD', 'OK']).toContain(res.body.balanceStatus);

    const participants = await prisma.matchParticipant.findMany({ where: { matchId } });
    expect(participants.every((p) => p.assignedTeam === 'A' || p.assignedTeam === 'B')).toBe(true);
    const teamA = participants.filter((p) => p.assignedTeam === 'A');
    expect(teamA.length).toBe(4);
  });

  it('algorithm never stacks the two strongest players together (unit)', () => {
    const players = [
      { playerId: '1', displayName: 'a', rating: 6.0, confidence: RatingConfidence.HIGH, position: PositionGroup.ATT, reliabilityScore: 100 },
      { playerId: '2', displayName: 'b', rating: 5.8, confidence: RatingConfidence.HIGH, position: PositionGroup.ATT, reliabilityScore: 100 },
      { playerId: '3', displayName: 'c', rating: 2.0, confidence: RatingConfidence.HIGH, position: PositionGroup.DEF, reliabilityScore: 100 },
      { playerId: '4', displayName: 'd', rating: 2.1, confidence: RatingConfidence.HIGH, position: PositionGroup.DEF, reliabilityScore: 100 },
    ];
    const result = balanceTeams(players);
    const teamOf = (id: string) =>
      result.teams.find((t) => t.players.some((p) => p.playerId === id))!.team;
    expect(teamOf('1')).not.toBe(teamOf('2'));
    expect(result.balanceStatus).toBe('GOOD');
  });
});
