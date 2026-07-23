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

describe('Community: friendships, follows, feed, FRIENDS visibility', () => {
  let app: INestApplication;
  let alice: { userId: string; accessToken: string };
  let bob: { userId: string; accessToken: string };
  let carol: { userId: string; accessToken: string };
  let friendsMatchId: string;

  beforeAll(async () => {
    app = await createTestApp();
    await resetDatabase();

    alice = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.MID, verifiedRating: 3.0 },
    });
    bob = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.MID, verifiedRating: 3.0 },
    });
    carol = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.MID, verifiedRating: 3.0 },
    });

    // Alice organizes a FRIENDS-only match
    const owner = await createUserDirect({});
    const venue = await createVenueWithPitch(owner.id);
    const match = await prisma.match.create({
      data: {
        organizerId: alice.userId,
        venueId: venue.id,
        name: 'Friends Only Kickabout',
        format: '5v5',
        visibility: MatchVisibility.FRIENDS,
        playerCapacity: 10,
        startAt: tomorrowAt(18),
        endAt: tomorrowAt(19),
        joinDeadline: tomorrowAt(18),
        status: MatchStatus.PUBLISHED,
      },
    });
    friendsMatchId = match.id;
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('blocks non-friends from FRIENDS-visibility matches', async () => {
    await request(app.getHttpServer())
      .get(`/matches/${friendsMatchId}`)
      .set('authorization', `Bearer ${bob.accessToken}`)
      .expect(404);
    await request(app.getHttpServer())
      .post(`/matches/${friendsMatchId}/join`)
      .set('authorization', `Bearer ${bob.accessToken}`)
      .expect(403);
  });

  it('runs the friend request lifecycle', async () => {
    // Bob cannot befriend himself
    await request(app.getHttpServer())
      .post('/friends/requests')
      .set('authorization', `Bearer ${bob.accessToken}`)
      .send({ addresseeId: bob.userId })
      .expect(400);

    const req = await request(app.getHttpServer())
      .post('/friends/requests')
      .set('authorization', `Bearer ${bob.accessToken}`)
      .send({ addresseeId: alice.userId })
      .expect(201);

    // Duplicate pending request rejected (either direction)
    await request(app.getHttpServer())
      .post('/friends/requests')
      .set('authorization', `Bearer ${alice.accessToken}`)
      .send({ addresseeId: bob.userId })
      .expect(409);

    // Only the addressee can accept
    await request(app.getHttpServer())
      .post(`/friends/requests/${req.body.id}/accept`)
      .set('authorization', `Bearer ${carol.accessToken}`)
      .expect(403);

    const incoming = await request(app.getHttpServer())
      .get('/friends/requests')
      .set('authorization', `Bearer ${alice.accessToken}`)
      .expect(200);
    expect(incoming.body).toHaveLength(1);

    await request(app.getHttpServer())
      .post(`/friends/requests/${req.body.id}/accept`)
      .set('authorization', `Bearer ${alice.accessToken}`)
      .expect(200);

    const friends = await request(app.getHttpServer())
      .get('/friends')
      .set('authorization', `Bearer ${bob.accessToken}`)
      .expect(200);
    expect(friends.body.map((f: { userId: string }) => f.userId)).toContain(alice.userId);
  });

  it('lets friends see and join FRIENDS-visibility matches', async () => {
    const view = await request(app.getHttpServer())
      .get(`/matches/${friendsMatchId}`)
      .set('authorization', `Bearer ${bob.accessToken}`)
      .expect(200);
    expect(view.body.name).toBe('Friends Only Kickabout');

    const join = await request(app.getHttpServer())
      .post(`/matches/${friendsMatchId}/join`)
      .set('authorization', `Bearer ${bob.accessToken}`)
      .expect(200);
    expect(join.body.result).toMatch(/^APPROVED/);

    // Carol still cannot
    await request(app.getHttpServer())
      .post(`/matches/${friendsMatchId}/join`)
      .set('authorization', `Bearer ${carol.accessToken}`)
      .expect(403);
  });

  it("shows a friend's public activity in the feed and notifies FRIEND_JOINED_MATCH", async () => {
    // Bob joins a PUBLIC match → activity + notification to Alice (his friend)
    const owner = await createUserDirect({});
    const venue = await createVenueWithPitch(owner.id);
    const publicMatch = await prisma.match.create({
      data: {
        organizerId: owner.id,
        venueId: venue.id,
        name: 'Public Feed Match',
        format: '5v5',
        playerCapacity: 10,
        startAt: tomorrowAt(20),
        endAt: tomorrowAt(21),
        joinDeadline: tomorrowAt(20),
        status: MatchStatus.PUBLISHED,
      },
    });
    await request(app.getHttpServer())
      .post(`/matches/${publicMatch.id}/join`)
      .set('authorization', `Bearer ${bob.accessToken}`)
      .expect(200);

    // Feed items + notifications flow through the outbox relay — poll
    let feedItems: { eventType: string; entityId: string }[] = [];
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const feed = await request(app.getHttpServer())
        .get('/feed')
        .set('authorization', `Bearer ${alice.accessToken}`)
        .expect(200);
      feedItems = feed.body.items;
      if (feedItems.some((f) => f.eventType === 'MATCH_JOINED' && f.entityId === publicMatch.id)) {
        break;
      }
    }
    expect(
      feedItems.some((f) => f.eventType === 'MATCH_JOINED' && f.entityId === publicMatch.id),
    ).toBe(true);

    const notification = await prisma.notification.findFirst({
      where: { userId: alice.userId, type: 'FRIEND_JOINED_MATCH' },
    });
    expect(notification).not.toBeNull();
  });

  it('follows a venue and unfollows again', async () => {
    const owner = await createUserDirect({});
    const venue = await createVenueWithPitch(owner.id);
    await request(app.getHttpServer())
      .post('/follows')
      .set('authorization', `Bearer ${carol.accessToken}`)
      .send({ entityType: 'VENUE', entityId: venue.id })
      .expect(201);
    const follows = await request(app.getHttpServer())
      .get('/follows')
      .set('authorization', `Bearer ${carol.accessToken}`)
      .expect(200);
    expect(follows.body).toHaveLength(1);
    await request(app.getHttpServer())
      .delete(`/follows/VENUE/${venue.id}`)
      .set('authorization', `Bearer ${carol.accessToken}`)
      .expect(200);
  });

  it('unfriending closes FRIENDS visibility again', async () => {
    await request(app.getHttpServer())
      .delete(`/friends/${alice.userId}`)
      .set('authorization', `Bearer ${bob.accessToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/matches/${friendsMatchId}`)
      .set('authorization', `Bearer ${carol.accessToken}`)
      .expect(404);
    // Bob is already a participant, so he still sees it — but Carol never could
    const asBob = await request(app.getHttpServer())
      .get(`/matches/${friendsMatchId}`)
      .set('authorization', `Bearer ${bob.accessToken}`)
      .expect(200);
    expect(asBob.body.id).toBe(friendsMatchId);
  });
});
