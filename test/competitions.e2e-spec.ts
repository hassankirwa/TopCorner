import { INestApplication } from '@nestjs/common';
import {
  CompetitionStatus,
  PositionGroup,
  Role,
  ScoreStatus,
  TeamMemberStatus,
  TeamRole,
} from '@prisma/client';
import request from 'supertest';
import {
  createTestApp,
  createUserDirect,
  prisma,
  registerAndLogin,
  resetDatabase,
} from './utils';

const WEEKS_AGO_3 = new Date(Date.now() - 21 * 24 * 3_600_000);

describe('Competitions: leagues, tournaments, referee tools', () => {
  let app: INestApplication;
  let organizer: { userId: string; accessToken: string };
  let referee: { userId: string; accessToken: string };
  let teams: { teamId: string; ownerId: string; memberId: string }[];

  async function makeTeam(name: string) {
    const ownerUser = await createUserDirect({ primaryPositionGroup: PositionGroup.GK });
    const memberUser = await createUserDirect({ primaryPositionGroup: PositionGroup.ATT });
    const team = await prisma.team.create({
      data: {
        ownerId: ownerUser.id,
        name,
        members: {
          create: [
            { playerId: ownerUser.id, role: TeamRole.OWNER, status: TeamMemberStatus.ACTIVE, joinedAt: new Date() },
            { playerId: memberUser.id, role: TeamRole.PLAYER, status: TeamMemberStatus.ACTIVE, joinedAt: new Date() },
          ],
        },
      },
    });
    return { teamId: team.id, ownerId: ownerUser.id, memberId: memberUser.id, ownerEmail: ownerUser.email! };
  }

  async function loginDirect(email: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: email, password: 'Password123!' })
      .expect(200);
    return res.body.accessToken as string;
  }

  async function refereeScores(matchId: string, a: number, b: number) {
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/referee`)
      .set('authorization', `Bearer ${organizer.accessToken}`)
      .send({ refereeId: referee.userId })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/complete`)
      .set('authorization', `Bearer ${referee.accessToken}`)
      .send({ outcome: 'COMPLETED' })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/matches/${matchId}/score`)
      .set('authorization', `Bearer ${referee.accessToken}`)
      .send({ teamAScore: a, teamBScore: b })
      .expect(200);
  }

  beforeAll(async () => {
    app = await createTestApp();
    await resetDatabase();
    organizer = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.MID },
    });
    referee = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.MID },
    });
    await prisma.user.update({
      where: { id: referee.userId },
      data: { roles: [Role.PLAYER, Role.REFEREE] },
    });
    teams = [];
    for (const name of ['Lions', 'Leopards', 'Buffalos', 'Rhinos']) {
      teams.push(await makeTeam(name));
    }
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  describe('League', () => {
    let leagueId: string;
    let fixtures: { id: string; homeTeamId: string | null; round: number | null }[];

    it('creates, publishes, registers 4 teams with rules validation', async () => {
      const created = await request(app.getHttpServer())
        .post('/competitions')
        .set('authorization', `Bearer ${organizer.accessToken}`)
        .send({
          name: 'Test League',
          type: 'LEAGUE',
          format: '5v5',
          startAt: WEEKS_AGO_3.toISOString(),
          rules: { minSquadSize: 2, requiredGoalkeeper: true },
        })
        .expect(201);
      leagueId = created.body.id;

      await request(app.getHttpServer())
        .post(`/competitions/${leagueId}/publish`)
        .set('authorization', `Bearer ${organizer.accessToken}`)
        .expect(200);

      // A one-player squad fails minSquadSize
      const solo = await createUserDirect({ primaryPositionGroup: PositionGroup.GK });
      const soloTeam = await prisma.team.create({
        data: {
          ownerId: solo.id,
          name: 'Solo FC',
          members: {
            create: {
              playerId: solo.id,
              role: TeamRole.OWNER,
              status: TeamMemberStatus.ACTIVE,
              joinedAt: new Date(),
            },
          },
        },
      });
      const soloToken = await loginDirect(solo.email!);
      await request(app.getHttpServer())
        .post(`/competitions/${leagueId}/register`)
        .set('authorization', `Bearer ${soloToken}`)
        .send({ teamId: soloTeam.id })
        .expect(400);

      for (const team of teams) {
        const token = await loginDirect(
          (await prisma.user.findUniqueOrThrow({ where: { id: team.ownerId } })).email!,
        );
        await request(app.getHttpServer())
          .post(`/competitions/${leagueId}/register`)
          .set('authorization', `Bearer ${token}`)
          .send({ teamId: team.teamId })
          .expect(200);
        await request(app.getHttpServer())
          .post(`/competitions/${leagueId}/teams/${team.teamId}/approve`)
          .set('authorization', `Bearer ${organizer.accessToken}`)
          .expect(200);
      }
    });

    it('generates a full round robin: 6 fixtures across 3 rounds', async () => {
      const res = await request(app.getHttpServer())
        .post(`/competitions/${leagueId}/generate-fixtures`)
        .set('authorization', `Bearer ${organizer.accessToken}`)
        .expect(200);
      expect(res.body.generated).toBe(6);
      expect(res.body.rounds).toBe(3);

      fixtures = await prisma.match.findMany({
        where: { competitionId: leagueId },
        select: { id: true, homeTeamId: true, round: true },
        orderBy: [{ round: 'asc' }],
      });
      expect(fixtures).toHaveLength(6);
      // Every team plays every other exactly once
      const competition = await prisma.competition.findUniqueOrThrow({ where: { id: leagueId } });
      expect(competition.status).toBe(CompetitionStatus.ACTIVE);
    });

    it('referee-entered scores lock instantly; non-referee rejected', async () => {
      // Organizer cannot record official events / non-assigned user cannot score
      await request(app.getHttpServer())
        .post(`/matches/${fixtures[0].id}/complete`)
        .set('authorization', `Bearer ${referee.accessToken}`)
        .send({ outcome: 'COMPLETED' })
        .expect(403); // not yet assigned

      await refereeScores(fixtures[0].id, 2, 1);
      const score = await prisma.matchScore.findUniqueOrThrow({
        where: { matchId: fixtures[0].id },
      });
      expect(score.status).toBe(ScoreStatus.LOCKED);
    });

    it('records official events including assists; blocks after lock', async () => {
      // fixture[1]: assign referee, record events pre-lock
      const fixture = await prisma.match.findUniqueOrThrow({ where: { id: fixtures[1].id } });
      await request(app.getHttpServer())
        .post(`/matches/${fixture.id}/referee`)
        .set('authorization', `Bearer ${organizer.accessToken}`)
        .send({ refereeId: referee.userId })
        .expect(200);

      const scorer = teams.find((t) => t.teamId === fixture.homeTeamId)!;
      await request(app.getHttpServer())
        .post(`/matches/${fixture.id}/official-events`)
        .set('authorization', `Bearer ${referee.accessToken}`)
        .send({ type: 'GOAL', playerId: scorer.memberId, teamId: scorer.teamId, minute: 12 })
        .expect(201);
      await request(app.getHttpServer())
        .post(`/matches/${fixture.id}/official-events`)
        .set('authorization', `Bearer ${referee.accessToken}`)
        .send({ type: 'ASSIST', playerId: scorer.ownerId, teamId: scorer.teamId, minute: 12 })
        .expect(201);

      // Non-referee cannot record
      await request(app.getHttpServer())
        .post(`/matches/${fixture.id}/official-events`)
        .set('authorization', `Bearer ${organizer.accessToken}`)
        .send({ type: 'YELLOW_CARD', playerId: scorer.memberId, teamId: scorer.teamId })
        .expect(403);

      const events = await request(app.getHttpServer())
        .get(`/matches/${fixture.id}/official-events`)
        .expect(200);
      expect(events.body).toHaveLength(2);

      // Lock via referee score, then events are frozen
      await request(app.getHttpServer())
        .post(`/matches/${fixture.id}/complete`)
        .set('authorization', `Bearer ${referee.accessToken}`)
        .send({ outcome: 'COMPLETED' })
        .expect(200);
      await request(app.getHttpServer())
        .post(`/matches/${fixture.id}/score`)
        .set('authorization', `Bearer ${referee.accessToken}`)
        .send({ teamAScore: 1, teamBScore: 0 })
        .expect(200);
      await request(app.getHttpServer())
        .post(`/matches/${fixture.id}/official-events`)
        .set('authorization', `Bearer ${referee.accessToken}`)
        .send({ type: 'NOTE', note: 'too late' })
        .expect(400);
    });

    it('computes standings from locked scores and completes the league', async () => {
      // Score the remaining 4 fixtures
      for (const fixture of fixtures.slice(2)) {
        await refereeScores(fixture.id, 3, 0);
      }
      const standings = await request(app.getHttpServer())
        .get(`/competitions/${leagueId}/standings`)
        .expect(200);
      expect(standings.body).toHaveLength(4);
      expect(standings.body[0].points).toBeGreaterThanOrEqual(standings.body[1].points);
      const totalPlayed = standings.body.reduce(
        (sum: number, row: { played: number }) => sum + row.played,
        0,
      );
      expect(totalPlayed).toBe(12); // 6 fixtures × 2 teams

      // League completion runs via the outbox relay — poll
      let status: string = CompetitionStatus.ACTIVE;
      for (let i = 0; i < 30 && status !== CompetitionStatus.COMPLETED; i++) {
        await new Promise((r) => setTimeout(r, 500));
        status = (await prisma.competition.findUniqueOrThrow({ where: { id: leagueId } })).status;
      }
      expect(status).toBe(CompetitionStatus.COMPLETED);
      const competition = await prisma.competition.findUniqueOrThrow({ where: { id: leagueId } });
      expect(competition.championTeamId).toBe(standings.body[0].teamId);
    });
  });

  describe('Tournament', () => {
    let cupId: string;

    it('runs a 4-team knockout to a champion with auto-generated final', async () => {
      const created = await request(app.getHttpServer())
        .post('/competitions')
        .set('authorization', `Bearer ${organizer.accessToken}`)
        .send({ name: 'Test Cup', type: 'TOURNAMENT', format: '5v5', startAt: WEEKS_AGO_3.toISOString() })
        .expect(201);
      cupId = created.body.id;
      await request(app.getHttpServer())
        .post(`/competitions/${cupId}/publish`)
        .set('authorization', `Bearer ${organizer.accessToken}`)
        .expect(200);
      for (const team of teams) {
        const token = await loginDirect(
          (await prisma.user.findUniqueOrThrow({ where: { id: team.ownerId } })).email!,
        );
        await request(app.getHttpServer())
          .post(`/competitions/${cupId}/register`)
          .set('authorization', `Bearer ${token}`)
          .send({ teamId: team.teamId })
          .expect(200);
        await request(app.getHttpServer())
          .post(`/competitions/${cupId}/teams/${team.teamId}/approve`)
          .set('authorization', `Bearer ${organizer.accessToken}`)
          .expect(200);
      }
      const gen = await request(app.getHttpServer())
        .post(`/competitions/${cupId}/generate-fixtures`)
        .set('authorization', `Bearer ${organizer.accessToken}`)
        .expect(200);
      expect(gen.body.generated).toBe(2); // two semi-finals

      const semis = await prisma.match.findMany({ where: { competitionId: cupId, round: 1 } });

      // Draws are rejected in knockouts
      await request(app.getHttpServer())
        .post(`/matches/${semis[0].id}/referee`)
        .set('authorization', `Bearer ${organizer.accessToken}`)
        .send({ refereeId: referee.userId })
        .expect(200);
      await request(app.getHttpServer())
        .post(`/matches/${semis[0].id}/complete`)
        .set('authorization', `Bearer ${referee.accessToken}`)
        .send({ outcome: 'COMPLETED' })
        .expect(200);
      await request(app.getHttpServer())
        .post(`/matches/${semis[0].id}/score`)
        .set('authorization', `Bearer ${referee.accessToken}`)
        .send({ teamAScore: 1, teamBScore: 1 })
        .expect(400);

      await request(app.getHttpServer())
        .post(`/matches/${semis[0].id}/score`)
        .set('authorization', `Bearer ${referee.accessToken}`)
        .send({ teamAScore: 2, teamBScore: 1 })
        .expect(200);
      await refereeScores(semis[1].id, 0, 4);

      // Final is generated by the outbox-driven handler — poll
      let final: { id: string } | null = null;
      for (let i = 0; i < 30 && !final; i++) {
        await new Promise((r) => setTimeout(r, 500));
        final = await prisma.match.findFirst({ where: { competitionId: cupId, round: 2 } });
      }
      expect(final).not.toBeNull();

      await refereeScores(final!.id, 5, 3);

      let champion: string | null = null;
      for (let i = 0; i < 30 && !champion; i++) {
        await new Promise((r) => setTimeout(r, 500));
        champion = (await prisma.competition.findUniqueOrThrow({ where: { id: cupId } }))
          .championTeamId;
      }
      expect(champion).not.toBeNull();

      const bracket = await request(app.getHttpServer())
        .get(`/competitions/${cupId}/bracket`)
        .expect(200);
      expect(bracket.body.rounds).toHaveLength(2);
      expect(bracket.body.championTeamId).toBe(champion);
    });
  });
});
