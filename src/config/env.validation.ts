import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().min(1),
  REDIS_HOST: z.string().default('127.0.0.1'),
  REDIS_PORT: z.coerce.number().default(6379),
  JWT_ACCESS_SECRET: z.string().min(10),
  JWT_ACCESS_TTL: z.coerce.number().default(900),
  JWT_REFRESH_SECRET: z.string().min(10),
  JWT_REFRESH_TTL: z.coerce.number().default(2_592_000),
  BOOKING_HOLD_TTL_MINUTES: z.coerce.number().default(10),
  MATCH_PAYMENT_TIMEOUT_MINUTES: z.coerce.number().default(15),
  PAYSTACK_SECRET_KEY: z.string().default(''),
  PAYSTACK_PUBLIC_KEY: z.string().default(''),
  PAYSTACK_BASE_URL: z.string().default('https://api.paystack.co'),
  SPLIT_FUNDING_DEADLINE_HOURS: z.coerce.number().default(24),
  OTP_DEV_ECHO: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(config);
  if (!parsed.success) {
    throw new Error(`Invalid environment configuration: ${parsed.error.message}`);
  }
  return parsed.data;
}
