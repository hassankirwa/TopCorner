import { INestApplication } from '@nestjs/common';
import { MatchStatus, MatchVisibility, PositionGroup } from '@prisma/client';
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

describe('Teams & TEAM visibility', () => {
  let app: INestApplication;
  let owner: { userId: string; accessToken: string };
  let member: { userId: string; accessToken: string };
  let outsider: { userId: string; accessToken: string };
  let teamId: string;

  beforeAll(async () => {
    app = await createTestApp();
    await resetDatabase();
    owner = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.MID, verifiedRating: 3.0 },
    });
    member = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.ATT, verifiedRating: 3.0 },
    });
    outsider = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.DEF, verifiedRating: 3.0 },
    });
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('creates a team with the creator as OWNER', async () => {
    const res = await request(app.getHttpServer())
      .post('/teams')
      .set('authorization', `Bearer ${owner.accessToken}`)
      .send({ name: 'Test United', city: 'Nairobi' })
      .expect(201);
    teamId = res.body.id;
    expect(res.body.members).toHaveLength(1);
    expect(res.body.members[0].role).toBe('OWNER');
  });

  it('invites a player who accepts; outsider cannot invite', async () => {
    await request(app.getHttpServer())
      .post(`/teams/${teamId}/invites`)
      .set('authorization', `Bearer ${outsider.accessToken}`)
      .send({ playerId: member.userId })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/teams/${teamId}/invites`)
      .set('authorization', `Bearer ${owner.accessToken}`)
      .send({ playerId: member.userId })
      .expect(201);

    const invite = await prisma.notification.findFirst({
      where: { userId: member.userId, type: 'TEAM_INVITE' },
    });
    expect(invite).not.toBeNull();

    await request(app.getHttpServer())
      .post(`/teams/${teamId}/invites/accept`)
      .set('authorization', `Bearer ${member.accessToken}`)
      .expect(200);

    const team = await request(app.getHttpServer()).get(`/teams/${teamId}`).expect(200);
    const active = team.body.members.filter((m: { status: string }) => m.status === 'ACTIVE');
    expect(active).toHaveLength(2);
  });

  it('manages roles and shirt numbers with conflicts rejected', async () => {
    await request(app.getHttpServer())
      .patch(`/teams/${teamId}/members/${member.userId}`)
      .set('authorization', `Bearer ${owner.accessToken}`)
      .send({ role: 'CAPTAIN', shirtNumber: 10 })
      .expect(200);

    // Owner takes 10 → conflict
    await request(app.getHttpServer())
      .patch(`/teams/${teamId}/members/${owner.userId}`)
      .set('authorization', `Bearer ${owner.accessToken}`)
      .send({ shirtNumber: 10 })
      .expect(409);

    // Non-owner cannot change roles
    await request(app.getHttpServer())
      .patch(`/teams/${teamId}/members/${owner.userId}`)
      .set('authorization', `Bearer ${member.accessToken}`)
      .send({ role: 'MANAGER' })
      .expect(403);
  });

  it('gates TEAM-visibility matches to shared team members', async () => {
    const venueOwner = await createUserDirect({});
    const venue = await createVenueWithPitch(venueOwner.id);
    const match = await prisma.match.create({
      data: {
        organizerId: owner.userId,
        venueId: venue.id,
        name: 'Team Training',
        format: '5v5',
        visibility: MatchVisibility.TEAM,
        playerCapacity: 10,
        startAt: tomorrowAt(18),
        endAt: tomorrowAt(19),
        joinDeadline: tomorrowAt(18),
        status: MatchStatus.PUBLISHED,
      },
    });

    await request(app.getHttpServer())
      .post(`/matches/${match.id}/join`)
      .set('authorization', `Bearer ${outsider.accessToken}`)
      .expect(403);

    const join = await request(app.getHttpServer())
      .post(`/matches/${match.id}/join`)
      .set('authorization', `Bearer ${member.accessToken}`)
      .expect(200);
    expect(join.body.result).toMatch(/^APPROVED/);
  });

  it('owner cannot leave; member can; removed members lose access', async () => {
    await request(app.getHttpServer())
      .post(`/teams/${teamId}/leave`)
      .set('authorization', `Bearer ${owner.accessToken}`)
      .expect(400);

    await request(app.getHttpServer())
      .post(`/teams/${teamId}/leave`)
      .set('authorization', `Bearer ${member.accessToken}`)
      .expect(200);

    const team = await request(app.getHttpServer()).get(`/teams/${teamId}`).expect(200);
    const active = team.body.members.filter((m: { status: string }) => m.status === 'ACTIVE');
    expect(active).toHaveLength(1);
  });
});
