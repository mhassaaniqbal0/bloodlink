import { z } from 'zod';

/** Environment variables the API needs. Startup fails with a clear message if one is missing or wrong. */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1),
  /** Signs access tokens (HS256). At least 32 bytes: `openssl rand -base64 32`. */
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  /** The web app's origin, allowed by CORS. */
  WEB_ORIGIN: z
    .string()
    .default('http://localhost:3000')
    // Browsers send the origin without a trailing slash, so "https://site/" would never match.
    .transform((v) => v.trim().replace(/\/+$/, '')),
  /** Header holding the visitor's address when behind a proxy, for rate limits (see ClientIpThrottlerGuard). */
  CLIENT_IP_HEADER: z
    .string()
    .optional()
    .transform((v) => v?.trim().toLowerCase() || undefined),
  /** Web Push keys (`npx web-push generate-vapid-keys`). Without them, push alerts are switched off. */
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  /** A contact URL or mailto: that push services can use to reach the app's owner. */
  VAPID_SUBJECT: z.string().default('https://github.com/mhassaaniqbal0/bloodlink'),
  /** Resend API key. Without it, email alerts are switched off. */
  RESEND_API_KEY: z.string().optional(),
  /** Sender address. resend.dev's test sender only delivers to the Resend account's own email. */
  EMAIL_FROM: z.string().default('BloodLink <onboarding@resend.dev>'),
});

export type Env = z.infer<typeof envSchema>;

export const JWT_ISSUER = 'bloodlink-api';
export const JWT_AUDIENCE = 'bloodlink-web';
