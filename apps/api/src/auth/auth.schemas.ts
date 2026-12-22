import { z } from 'zod';

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address').max(254));

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

/** Pakistani mobile number: 03XXXXXXXXX or +923XXXXXXXXX (spaces and dashes allowed). Stored as +923XXXXXXXXX. */
export const pakistaniPhone = z
  .string()
  .transform((v) => v.replace(/[\s-]/g, ''))
  .pipe(z.string().regex(/^(\+92|0)3\d{9}$/, 'Enter a Pakistani mobile number, e.g. 03001234567'))
  .transform((v) => (v.startsWith('0') ? `+92${v.slice(1)}` : v));

export const signUpSchema = z.strictObject({
  name: z.string().trim().min(2, 'Name is too short').max(80),
  email,
  password,
  phone: pakistaniPhone.optional(),
  /** Hospitals and admins are not self-service: they are approved separately. */
  role: z.enum(['DONOR', 'REQUESTER']).default('DONOR'),
});
export type SignUpInput = z.infer<typeof signUpSchema>;

export const logInSchema = z.strictObject({
  email,
  // No length rules here: a wrong password should get the same answer as any other.
  password: z.string().min(1).max(128),
});
export type LogInInput = z.infer<typeof logInSchema>;

export const refreshSchema = z.strictObject({
  refreshToken: z.string().min(1).max(512),
});
export type RefreshInput = z.infer<typeof refreshSchema>;
