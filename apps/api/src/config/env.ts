import { z } from 'zod';

/** Environment variables the API needs. Startup fails with a clear message if one is missing or wrong. */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1),
  /** Signs access tokens (HS256). At least 32 bytes: `openssl rand -base64 32`. */
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  /** The web app's origin, allowed by CORS. */
  WEB_ORIGIN: z.string().default('http://localhost:3000'),
});

export type Env = z.infer<typeof envSchema>;

export const JWT_ISSUER = 'bloodlink-api';
export const JWT_AUDIENCE = 'bloodlink-web';
