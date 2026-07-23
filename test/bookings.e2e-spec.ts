import { INestApplication } from '@nestjs/common';
import { BookingStatus, PaymentStatus, PaymentPurpose } from '@prisma/client';
import { createHmac } from 'crypto';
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

describe('Bookings', () => {
  let app: INestApplication;
  let accessToken: string;
  let userId: string;
  let pitchId: string;
  let venueId: string;

  beforeAll(async () => {
    app = await createTestApp();
    await resetDatabase();
    const owner = await createUserDirect();
    const venue = await createVenueWithPitch(owner.id);
    venueId = venue.id;
    pitchId = venue.pitches[0].id;
    ({ accessToken, userId } = await registerAndLogin(app));
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('lists availability slots for tomorrow', async () => {
    const date = tomorrowAt(12).toISOString().slice(0, 10);
    const res = await request(app.getHttpServer())
      .get(`/venues/${venueId}/availability?date=${date}`)
      .expect(200);
    expect(res.body.length).toBe(14); // 08:00–22:00 hourly
    expect(res.body[0].price).toBe(2000);
  });

  it('holds a slot and blocks a second hold on the same slot', async () => {
    const startAt = tomorrowAt(10).toISOString();
    const endAt = tomorrowAt(11).toISOString();
    const hold = await request(app.getHttpServer())
      .post('/bookings/hold')
      .set('authorization', `Bearer ${accessToken}`)
      .send({ pitchId, startAt, endAt })
      .expect(201);
    expect(hold.body.status).toBe(BookingStatus.HELD);
    expect(hold.body.bookingReference).toMatch(/^TC-/);

    const second = await request(app.getHttpServer())
      .post('/bookings/hold')
      .set('authorization', `Bearer ${accessToken}`)
      .send({ pitchId, startAt, endAt });
    expect([400, 409]).toContain(second.status);
  });

  it('survives concurrent holds — exactly one wins', async () => {
    const startAt = tomorrowAt(14).toISOString();
    const endAt = tomorrowAt(15).toISOString();
    const attempts = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app.getHttpServer())
          .post('/bookings/hold')
          .set('authorization', `Bearer ${accessToken}`)
          .send({ pitchId, startAt, endAt }),
      ),
    );
    const wins = attempts.filter((r) => r.status === 201);
    expect(wins.length).toBe(1);
  });

  it('confirms a booking via a signed Paystack webhook', async () => {
    const startAt = tomorrowAt(16).toISOString();
    const endAt = tomorrowAt(17).toISOString();
    const hold = await request(app.getHttpServer())
      .post('/bookings/hold')
      .set('authorization', `Bearer ${accessToken}`)
      .send({ pitchId, startAt, endAt })
      .expect(201);
    const bookingId = hold.body.id as string;

    // Simulate a provider-created intent (initialize is an external call)
    const reference = `tc_test_${Date.now()}`;
    await prisma.paymentIntent.create({
      data: {
        userId,
        bookingId,
        purpose: PaymentPurpose.BOOKING,
        amount: 2000,
        currency: 'KES',
        status: PaymentStatus.PENDING,
        providerReference: reference,
      },
    });
    await prisma.booking.update({
      where: { id: bookingId },
      data: { status: BookingStatus.PAYMENT_PENDING },
    });

    const payload = JSON.stringify({
      event: 'charge.success',
      data: { reference, amount: 200000, currency: 'KES', channel: 'mobile_money' },
    });
    const signature = createHmac('sha512', process.env.PAYSTACK_SECRET_KEY!)
      .update(payload)
      .digest('hex');

    await request(app.getHttpServer())
      .post('/webhooks/paystack')
      .set('content-type', 'application/json')
      .set('x-paystack-signature', signature)
      .send(payload)
      .expect(200);

    const booking = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
    expect(booking.status).toBe(BookingStatus.CONFIRMED);
    expect(booking.paymentStatus).toBe(PaymentStatus.SUCCESS);

    // Redelivery is idempotent
    await request(app.getHttpServer())
      .post('/webhooks/paystack')
      .set('content-type', 'application/json')
      .set('x-paystack-signature', signature)
      .send(payload)
      .expect(200);
  });

  it('rejects webhooks with a bad signature', async () => {
    const payload = JSON.stringify({ event: 'charge.success', data: { reference: 'x' } });
    await request(app.getHttpServer())
      .post('/webhooks/paystack')
      .set('content-type', 'application/json')
      .set('x-paystack-signature', 'deadbeef')
      .send(payload)
      .expect(403);
  });
});
