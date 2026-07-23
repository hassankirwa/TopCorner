import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, prisma, resetDatabase } from './utils';

describe('Auth flow', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
    await resetDatabase();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  const email = 'auth-flow@test.local';
  const password = 'Password123!';
  let devCode: string;
  let refreshToken: string;

  it('registers a user pending verification', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email, password, displayName: 'Auth Flow' })
      .expect(201);
    expect(res.body.status).toBe('PENDING_VERIFICATION');
    expect(res.body.verification.devCode).toMatch(/^\d{6}$/);
    devCode = res.body.verification.devCode;
  });

  it('rejects duplicate registration', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email, password, displayName: 'Dup' })
      .expect(409);
  });

  it('blocks login before verification', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: email, password })
      .expect(403);
  });

  it('rejects a wrong OTP and accepts the right one', async () => {
    await request(app.getHttpServer())
      .post('/auth/verify-otp')
      .send({ identifier: email, code: '000000' })
      .expect(400);

    // wrong attempt invalidated nothing; but login attempt above re-issued a code —
    // fetch current state through a fresh login to get the newest devCode
    const relogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: email, password })
      .expect(403);
    devCode = relogin.body.devCode ?? devCode;

    const res = await request(app.getHttpServer())
      .post('/auth/verify-otp')
      .send({ identifier: email, code: devCode })
      .expect(200);
    expect(res.body.accessToken).toBeDefined();
    refreshToken = res.body.refreshToken;
  });

  it('logs in after verification and accesses /me', async () => {
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: email, password })
      .expect(200);
    const me = await request(app.getHttpServer())
      .get('/me')
      .set('authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    expect(me.body.email).toBe(email);
    expect(me.body.profile.displayName).toBe('Auth Flow');
  });

  it('rotates refresh tokens and detects reuse', async () => {
    const first = await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken })
      .expect(200);
    expect(first.body.refreshToken).not.toBe(refreshToken);

    // Reusing the consumed token revokes the whole family
    await request(app.getHttpServer()).post('/auth/refresh').send({ refreshToken }).expect(401);
    await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken: first.body.refreshToken })
      .expect(401);
  });

  it('rejects requests without a token', async () => {
    await request(app.getHttpServer()).get('/me').expect(401);
  });
});
