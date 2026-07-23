import { INestApplication } from '@nestjs/common';
import { BookingStatus, MatchStatus, PaymentStatus, PositionGroup } from '@prisma/client';
import { createHmac } from 'crypto';
import request from 'supertest';
import {
  FakePaystackProvider,
  createTestApp,
  prisma,
  registerAndLogin,
  resetDatabase,
  tomorrowAt,
} from './utils';
import { PAYMENT_PROVIDER } from '../src/modules/payments/payment-provider.interface';
import { MatchesProcessor } from '../src/modules/matches/matches.processor';
import { SurfaceType } from '@prisma/client';

function signedWebhook(reference: string, amountMinor: number) {
  const payload = JSON.stringify({
    event: 'charge.success',
    data: { reference, amount: amountMinor, currency: 'KES', channel: 'card' },
  });
  const signature = createHmac('sha512', process.env.PAYSTACK_SECRET_KEY!)
    .update(payload)
    .digest('hex');
  return { payload, signature };
}

describe('Payouts & split bookings (fully-funded-or-refunded)', () => {
  let app: INestApplication;
  let fakeProvider: FakePaystackProvider;
  let ownerToken: string;
  let venueId: string;
  let pitchId: string;

  beforeAll(async () => {
    app = await createTestApp({ fakePayments: true });
    fakeProvider = app.get(PAYMENT_PROVIDER);
    await resetDatabase();

    // A player self-upgrades to owner, sets a payout profile, creates a venue
    const owner = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.MID },
    });
    const upgraded = await request(app.getHttpServer())
      .post('/me/become-owner')
      .set('authorization', `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(upgraded.body.roles).toContain('VENUE_OWNER');
    ownerToken = upgraded.body.accessToken;

    const profile = await request(app.getHttpServer())
      .put('/me/payout-profile')
      .set('authorization', `Bearer ${ownerToken}`)
      .send({ businessName: 'Test Turf Ltd', bankCode: '044', accountNumber: '0123456789' })
      .expect(200);
    expect(profile.body.subaccountCode).toMatch(/^SUB_FAKE/);
    expect(profile.body.platformFeePercent).toBe(10);

    const venue = await request(app.getHttpServer())
      .post('/venues')
      .set('authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Split Test Arena', city: 'Nairobi', latitude: -1.29, longitude: 36.82 })
      .expect(201);
    venueId = venue.body.id;
    const pitch = await request(app.getHttpServer())
      .post(`/venues/${venueId}/pitches`)
      .set('authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Court 1',
        surfaceType: SurfaceType.ARTIFICIAL_TURF,
        formatSupported: ['5v5'],
        capacity: 10,
        basePrice: 2000,
      })
      .expect(201);
    pitchId = pitch.body.id;
    await request(app.getHttpServer())
      .post(`/venues/${venueId}/pitches/${pitchId}/availability-rules`)
      .set('authorization', `Bearer ${ownerToken}`)
      .send({ dayOfWeek: tomorrowAt(12).getUTCDay(), startTime: '08:00', endTime: '22:00', slotDurationMinutes: 60 })
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  async function holdAndCreateSplitMatch(organizerToken: string, hourLocal: number, capacity: number) {
    const hold = await request(app.getHttpServer())
      .post('/bookings/hold')
      .set('authorization', `Bearer ${organizerToken}`)
      .send({
        pitchId,
        startAt: tomorrowAt(hourLocal).toISOString(),
        endAt: tomorrowAt(hourLocal + 1).toISOString(),
      })
      .expect(201);
    const match = await request(app.getHttpServer())
      .post('/matches')
      .set('authorization', `Bearer ${organizerToken}`)
      .send({
        name: `Split Match ${hourLocal}`,
        format: '5v5',
        playerCapacity: capacity,
        bookingId: hold.body.id,
        splitPayment: true,
        startAt: tomorrowAt(hourLocal).toISOString(),
        endAt: tomorrowAt(hourLocal + 1).toISOString(),
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/matches/${match.body.id}/publish`)
      .set('authorization', `Bearer ${organizerToken}`)
      .expect(200);
    return { bookingId: hold.body.id as string, match: match.body };
  }

  it('direct booking payments carry the venue owner subaccount (90/10)', async () => {
    const player = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.MID },
    });
    const hold = await request(app.getHttpServer())
      .post('/bookings/hold')
      .set('authorization', `Bearer ${player.accessToken}`)
      .send({
        pitchId,
        startAt: tomorrowAt(8).toISOString(),
        endAt: tomorrowAt(9).toISOString(),
      })
      .expect(201);
    const pay = await request(app.getHttpServer())
      .post(`/bookings/${hold.body.id}/pay`)
      .set('authorization', `Bearer ${player.accessToken}`)
      .send({ channel: 'card' })
      .expect(200);
    expect(pay.body.payout).toBe('SPLIT_TO_OWNER');

    const lastInit = fakeProvider.initializedWith.at(-1)!;
    expect(lastInit.subaccountCode).toMatch(/^SUB_FAKE/);
    expect(lastInit.amountMinor).toBe(200000);
  });

  it('splits the turf fee equally and confirms the booking when fully funded', async () => {
    const organizer = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.MID },
    });
    const { bookingId, match } = await holdAndCreateSplitMatch(organizer.accessToken, 10, 4);
    expect(Number(match.pricePerPlayer)).toBe(500); // 2000 / 4
    expect(match.splitBooking).toBe(true);

    // 4 players (incl. organizer) join and pay their shares
    const joiners = [organizer];
    for (let i = 0; i < 3; i++) {
      joiners.push(
        await registerAndLogin(app, { profile: { primaryPositionGroup: PositionGroup.MID } }),
      );
    }
    for (const [index, joiner] of joiners.entries()) {
      const join = await request(app.getHttpServer())
        .post(`/matches/${match.id}/join`)
        .set('authorization', `Bearer ${joiner.accessToken}`)
        .expect(200);
      expect(join.body.payment.required).toBe(true);

      // Share intents route to the venue owner's subaccount
      const lastInit = fakeProvider.initializedWith.at(-1)!;
      expect(lastInit.subaccountCode).toMatch(/^SUB_FAKE/);
      expect(lastInit.amountMinor).toBe(50000); // KES 500

      const { payload, signature } = signedWebhook(lastInit.reference, 50000);
      await request(app.getHttpServer())
        .post('/webhooks/paystack')
        .set('content-type', 'application/json')
        .set('x-paystack-signature', signature)
        .send(payload)
        .expect(200);

      const booking = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
      if (index < joiners.length - 1) {
        expect(booking.status).toBe(BookingStatus.HELD); // not yet fully funded
      } else {
        expect(booking.status).toBe(BookingStatus.CONFIRMED); // fully funded!
        expect(booking.paymentStatus).toBe(PaymentStatus.SUCCESS);
      }
    }
  });

  it('releases the booking and refunds paid shares when underfunded at the deadline', async () => {
    const organizer = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.MID },
    });
    const { bookingId, match } = await holdAndCreateSplitMatch(organizer.accessToken, 14, 4);

    // Only one player pays
    const join = await request(app.getHttpServer())
      .post(`/matches/${match.id}/join`)
      .set('authorization', `Bearer ${organizer.accessToken}`)
      .expect(200);
    expect(join.body.payment.required).toBe(true);
    const lastInit = fakeProvider.initializedWith.at(-1)!;
    const { payload, signature } = signedWebhook(lastInit.reference, 50000);
    await request(app.getHttpServer())
      .post('/webhooks/paystack')
      .set('content-type', 'application/json')
      .set('x-paystack-signature', signature)
      .send(payload)
      .expect(200);

    // Run the funding-deadline job directly (no waiting for the delayed job)
    const refundsBefore = fakeProvider.refunds.length;
    await app.get(MatchesProcessor).enforceFundingDeadline({ matchId: match.id, bookingId });

    const booking = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
    expect(booking.status).toBe(BookingStatus.EXPIRED);
    const cancelledMatch = await prisma.match.findUniqueOrThrow({ where: { id: match.id } });
    expect(cancelledMatch.status).toBe(MatchStatus.CANCELLED);
    expect(fakeProvider.refunds.length).toBe(refundsBefore + 1);
    const intent = await prisma.paymentIntent.findFirst({
      where: { matchId: match.id, userId: organizer.userId },
    });
    expect(intent!.status).toBe(PaymentStatus.REFUNDED);
    const participant = await prisma.matchParticipant.findUniqueOrThrow({
      where: { matchId_playerId: { matchId: match.id, playerId: organizer.userId } },
    });
    expect(participant.cancellationReason).toBe('FUNDING_FAILED');
  });

  it('refunds a paid share when the player leaves before funding completes', async () => {
    const organizer = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.MID },
    });
    const player = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.MID },
    });
    const { match } = await holdAndCreateSplitMatch(organizer.accessToken, 17, 4);

    await request(app.getHttpServer())
      .post(`/matches/${match.id}/join`)
      .set('authorization', `Bearer ${player.accessToken}`)
      .expect(200);
    const lastInit = fakeProvider.initializedWith.at(-1)!;
    const { payload, signature } = signedWebhook(lastInit.reference, 50000);
    await request(app.getHttpServer())
      .post('/webhooks/paystack')
      .set('content-type', 'application/json')
      .set('x-paystack-signature', signature)
      .send(payload)
      .expect(200);

    const refundsBefore = fakeProvider.refunds.length;
    await request(app.getHttpServer())
      .post(`/matches/${match.id}/leave`)
      .set('authorization', `Bearer ${player.accessToken}`)
      .expect(200);
    expect(fakeProvider.refunds.length).toBe(refundsBefore + 1);
  });

  it('pays without a split when the venue owner has no payout profile', async () => {
    // New owner without payout profile
    const rawOwner = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.MID },
    });
    const upgraded = await request(app.getHttpServer())
      .post('/me/become-owner')
      .set('authorization', `Bearer ${rawOwner.accessToken}`)
      .expect(200);
    const venue = await request(app.getHttpServer())
      .post('/venues')
      .set('authorization', `Bearer ${upgraded.body.accessToken}`)
      .send({ name: 'No Payout Grounds', city: 'Nairobi', latitude: -1.3, longitude: 36.8 })
      .expect(201);
    const pitch = await request(app.getHttpServer())
      .post(`/venues/${venue.body.id}/pitches`)
      .set('authorization', `Bearer ${upgraded.body.accessToken}`)
      .send({
        name: 'P1',
        surfaceType: SurfaceType.ARTIFICIAL_TURF,
        formatSupported: ['5v5'],
        capacity: 10,
        basePrice: 1500,
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/venues/${venue.body.id}/pitches/${pitch.body.id}/availability-rules`)
      .set('authorization', `Bearer ${upgraded.body.accessToken}`)
      .send({ dayOfWeek: tomorrowAt(12).getUTCDay(), startTime: '08:00', endTime: '20:00', slotDurationMinutes: 60 })
      .expect(201);

    const player = await registerAndLogin(app, {
      profile: { primaryPositionGroup: PositionGroup.MID },
    });
    const hold = await request(app.getHttpServer())
      .post('/bookings/hold')
      .set('authorization', `Bearer ${player.accessToken}`)
      .send({
        pitchId: pitch.body.id,
        startAt: tomorrowAt(9).toISOString(),
        endAt: tomorrowAt(10).toISOString(),
      })
      .expect(201);
    const pay = await request(app.getHttpServer())
      .post(`/bookings/${hold.body.id}/pay`)
      .set('authorization', `Bearer ${player.accessToken}`)
      .send({})
      .expect(200);
    expect(pay.body.payout).toBe('PLATFORM_HELD');
    expect(fakeProvider.initializedWith.at(-1)!.subaccountCode).toBeUndefined();
  });
});
