import { INestApplication } from '@nestjs/common';
import {
  AttendanceStatus,
  BookingStatus,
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
  tomorrowAt,
} from './utils';

async function loginDirect(app: INestApplication, email: string): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ identifier: email, password: 'Password123!' })
    .expect(200);
  return res.body.accessToken as string;
}

describe('Owner tools: dashboard, analytics, staff, dynamic pricing', () => {
  let app: INestApplication;
  let ownerToken: string;
  let ownerId: string;
  let venueId: string;
  let pitchId: string;

  beforeAll(async () => {
    app = await createTestApp();
    await resetDatabase();
    const owner = await createUserDirect({ primaryPositionGroup: PositionGroup.MID });
    ownerId = owner.id;
    ownerToken = await loginDirect(app, owner.email!);
    const venue = await createVenueWithPitch(ownerId);
    venueId = venue.id;
    pitchId = venue.pitches[0].id;

    // A confirmed booking today for dashboard/analytics numbers
    const player = await createUserDirect({});
    await prisma.booking.create({
      data: {
        bookingReference: 'TC-OWNERTEST1',
        userId: player.id,
        venueId,
        pitchId,
        startAt: tomorrowAt(10),
        endAt: tomorrowAt(11),
        durationMinutes: 60,
        subtotal: 2000,
        total: 2000,
        status: BookingStatus.CONFIRMED,
      },
    });
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('lists venue bookings for the owner; blocks strangers', async () => {
    const res = await request(app.getHttpServer())
      .get(`/venues/${venueId}/bookings`)
      .set('authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].bookingReference).toBe('TC-OWNERTEST1');

    const stranger = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.MID },
    });
    await request(app.getHttpServer())
      .get(`/venues/${venueId}/bookings`)
      .set('authorization', `Bearer ${stranger.accessToken}`)
      .expect(403);
  });

  it('serves the dashboard summary', async () => {
    const res = await request(app.getHttpServer())
      .get(`/venues/${venueId}/dashboard`)
      .set('authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(res.body.upcomingBookings.length).toBeGreaterThanOrEqual(1);
    expect(res.body.monthToDate.bookings).toBeGreaterThanOrEqual(1);
    expect(res.body.monthToDate.grossRevenue).toBeGreaterThanOrEqual(2000);
    expect(res.body.monthToDate.payoutConfigured).toBe(false);
  });

  it('serves analytics with utilization and revenue split', async () => {
    const from = new Date(Date.now() - 24 * 3_600_000).toISOString();
    const to = new Date(Date.now() + 3 * 24 * 3_600_000).toISOString();
    const res = await request(app.getHttpServer())
      .get(`/venues/${venueId}/analytics?from=${from}&to=${to}`)
      .set('authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(res.body.totals.gross).toBeGreaterThanOrEqual(2000);
    expect(res.body.series.length).toBeGreaterThan(0);
    expect(res.body.uniqueCustomers).toBe(1);
    const bookedDay = res.body.series.find((d: { bookedHours: number }) => d.bookedHours > 0);
    expect(bookedDay.utilization).toBeGreaterThan(0);
  });

  it('manages venue staff, and staff check-in is venue-scoped', async () => {
    const staffUser = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.MID },
    });
    await request(app.getHttpServer())
      .post(`/venues/${venueId}/staff`)
      .set('authorization', `Bearer ${ownerToken}`)
      .send({ userId: staffUser.userId })
      .expect(201);
    const list = await request(app.getHttpServer())
      .get(`/venues/${venueId}/staff`)
      .set('authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(list.body).toHaveLength(1);

    // Match at THIS venue, in its check-in window, with an approved participant
    const organizer = await createUserDirect({ primaryPositionGroup: PositionGroup.MID });
    const participant = await createUserDirect({ primaryPositionGroup: PositionGroup.MID });
    const match = await prisma.match.create({
      data: {
        organizerId: organizer.id,
        venueId,
        name: 'Staff Checkin Match',
        format: '5v5',
        playerCapacity: 10,
        startAt: new Date(Date.now() - 5 * 60_000),
        endAt: new Date(Date.now() + 55 * 60_000),
        checkinOpenAt: new Date(Date.now() - 50 * 60_000),
        status: MatchStatus.FULL,
        participants: {
          create: { playerId: participant.id, joinStatus: JoinStatus.APPROVED },
        },
      },
    });

    // Assigned staff can confirm check-in at their venue
    const staffToken = await (async () => {
      const login = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ identifier: staffUser.email, password: 'Password123!' })
        .expect(200);
      return login.body.accessToken as string;
    })();
    const checkin = await request(app.getHttpServer())
      .post(`/matches/${match.id}/participants/${participant.id}/check-in`)
      .set('authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect(checkin.body.attendanceStatus).toBe(AttendanceStatus.LATE);

    // A VENUE_STAFF-role user NOT assigned to this venue is rejected
    const otherStaff = await registerAndLogin(app, {
      roles: ['PLAYER', 'VENUE_STAFF'],
      profile: { primaryPositionGroup: PositionGroup.MID },
    });
    const participant2 = await createUserDirect({ primaryPositionGroup: PositionGroup.MID });
    await prisma.matchParticipant.create({
      data: { matchId: match.id, playerId: participant2.id, joinStatus: JoinStatus.APPROVED },
    });
    await request(app.getHttpServer())
      .post(`/matches/${match.id}/participants/${participant2.id}/check-in`)
      .set('authorization', `Bearer ${otherStaff.accessToken}`)
      .expect(403);

    // Remove staff
    await request(app.getHttpServer())
      .delete(`/venues/${venueId}/staff/${staffUser.userId}`)
      .set('authorization', `Bearer ${ownerToken}`)
      .expect(200);
  });

  it('applies occupancy-based dynamic pricing (PEAK and LAST_MINUTE)', async () => {
    // Enable dynamic pricing on the pitch
    await request(app.getHttpServer())
      .patch(`/venues/${venueId}/pitches/${pitchId}`)
      .set('authorization', `Bearer ${ownerToken}`)
      .send({ dynamicPricingEnabled: true, peakSurchargePercent: 20, peakOccupancyThreshold: 70 })
      .expect(200);

    // Tomorrow has 14 hourly slots (08–22); with the 10:00 booking from the
    // fixture plus 11 more (11:00–21:00), occupancy is 12/14 ≈ 86% (>70%)
    const filler = await createUserDirect({});
    for (let hour = 11; hour < 22; hour++) {
      await prisma.booking.create({
        data: {
          bookingReference: `TC-PEAK${hour}`,
          userId: filler.id,
          venueId,
          pitchId,
          startAt: tomorrowAt(hour),
          endAt: tomorrowAt(hour + 1),
          durationMinutes: 60,
          subtotal: 2000,
          total: 2000,
          status: BookingStatus.CONFIRMED,
        },
      });
    }
    const date = tomorrowAt(12).toISOString().slice(0, 10);
    const res = await request(app.getHttpServer())
      .get(`/venues/${venueId}/availability?date=${date}`)
      .expect(200);
    const peakSlot = res.body.find((s: { dynamicPricing: string }) => s.dynamicPricing === 'PEAK');
    expect(peakSlot).toBeDefined();
    expect(peakSlot.price).toBe(2400); // 2000 × 1.2

    // Day after tomorrow (empty, low occupancy): only slots within the
    // last-minute window get a discount — none, since it's >24h away
    const dayAfter = new Date(tomorrowAt(12).getTime() + 24 * 3_600_000)
      .toISOString()
      .slice(0, 10);
    const later = await request(app.getHttpServer())
      .get(`/venues/${venueId}/availability?date=${dayAfter}`)
      .expect(200);
    expect(later.body.every((s: { dynamicPricing: null }) => s.dynamicPricing === null)).toBe(true);
    expect(later.body[0].price).toBe(2000);
  });
});
