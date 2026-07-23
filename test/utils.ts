import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PrismaClient, Role, SurfaceType, UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import {
  CreateSubaccountParams,
  InitializePaymentParams,
  PAYMENT_PROVIDER,
} from '../src/modules/payments/payment-provider.interface';
import { PaystackProvider } from '../src/modules/payments/paystack.provider';

export const prisma = new PrismaClient();

/**
 * Stubs external Paystack calls with deterministic results while keeping the
 * REAL parseWebhook HMAC verification, so signature tests stay honest.
 */
export class FakePaystackProvider extends PaystackProvider {
  public initializedWith: InitializePaymentParams[] = [];
  public refunds: string[] = [];

  override async initialize(params: InitializePaymentParams) {
    this.initializedWith.push(params);
    return {
      authorizationUrl: `https://checkout.test/${params.reference}`,
      providerReference: params.reference,
    };
  }

  override async createSubaccount(params: CreateSubaccountParams) {
    return {
      subaccountCode:
        params.existingCode ?? `SUB_FAKE_${params.accountNumber.slice(-4)}`,
    };
  }

  override async refund(reference: string) {
    this.refunds.push(reference);
    return { accepted: true };
  }

  override async verify(): Promise<{ status: 'success' | 'failed' | 'pending' }> {
    return { status: 'pending' };
  }
}

export async function createTestApp(
  options: { fakePayments?: boolean } = {},
): Promise<INestApplication> {
  let builder = Test.createTestingModule({ imports: [AppModule] });
  if (options.fakePayments) {
    builder = builder.overrideProvider(PAYMENT_PROVIDER).useFactory({
      factory: (config: ConfigService) => new FakePaystackProvider(config),
      inject: [ConfigService],
    });
  }
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication({ rawBody: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  return app;
}

/** Truncate every domain table between suites (order-safe via CASCADE). */
export async function resetDatabase(): Promise<void> {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      users, venues, pitches, bookings, matches, match_participants,
      payment_intents, notifications, outbox_events, audit_logs
    CASCADE
  `);
}

let counter = 0;

export async function registerAndLogin(
  app: INestApplication,
  overrides: { roles?: Role[]; profile?: Record<string, unknown> } = {},
): Promise<{ userId: string; accessToken: string; email: string }> {
  counter += 1;
  const email = `user${counter}-${Date.now()}@test.local`;

  const reg = await request(app.getHttpServer())
    .post('/auth/register')
    .send({ email, password: 'Password123!', displayName: `Player ${counter}` })
    .expect(201);
  const code = reg.body.verification.devCode as string;

  const verify = await request(app.getHttpServer())
    .post('/auth/verify-otp')
    .send({ identifier: email, code })
    .expect(200);

  const userId = verify.body.userId as string;
  if (overrides.roles) {
    await prisma.user.update({ where: { id: userId }, data: { roles: overrides.roles } });
    // re-login so the JWT carries the new roles
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: email, password: 'Password123!' })
      .expect(200);
    verify.body.accessToken = login.body.accessToken;
  }
  if (overrides.profile) {
    await prisma.playerProfile.update({ where: { userId }, data: overrides.profile });
  }
  return { userId, accessToken: verify.body.accessToken as string, email };
}

export async function createVenueWithPitch(ownerId: string) {
  return prisma.venue.create({
    data: {
      ownerId,
      name: `Test Venue ${++counter}`,
      slug: `test-venue-${counter}-${Date.now()}`,
      city: 'Nairobi',
      latitude: -1.29,
      longitude: 36.82,
      status: 'ACTIVE',
      pitches: {
        create: {
          name: 'Pitch 1',
          surfaceType: SurfaceType.ARTIFICIAL_TURF,
          formatSupported: ['7v7'],
          capacity: 14,
          basePrice: 2000,
          availabilityRules: {
            create: [0, 1, 2, 3, 4, 5, 6].map((day) => ({
              dayOfWeek: day,
              startTime: '08:00',
              endTime: '22:00',
              slotDurationMinutes: 60,
            })),
          },
        },
      },
    },
    include: { pitches: true },
  });
}

/** Direct-insert an ACTIVE user (bypasses API) for fixtures. */
export async function createUserDirect(profile: Record<string, unknown> = {}) {
  counter += 1;
  const passwordHash = await argon2.hash('Password123!');
  return prisma.user.create({
    data: {
      email: `direct${counter}-${Date.now()}@test.local`,
      passwordHash,
      status: UserStatus.ACTIVE,
      roles: [Role.PLAYER],
      profile: { create: { displayName: `Direct ${counter}`, ...profile } },
    },
  });
}

/** Tomorrow at the given venue-local (UTC+3) hour. */
export function tomorrowAt(hourLocal: number): Date {
  const d = new Date(Date.now() + 24 * 3_600_000);
  const yyyyMmDd = new Date(d.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
  return new Date(`${yyyyMmDd}T${String(hourLocal).padStart(2, '0')}:00:00+03:00`);
}
