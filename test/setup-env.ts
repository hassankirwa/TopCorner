process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://hassan@localhost/topcorner_test?host=/var/run/postgresql';
process.env.OTP_DEV_ECHO = 'true';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-1234';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-1234';
process.env.PAYSTACK_SECRET_KEY = 'sk_test_webhook_secret';
