import { logInSchema, signUpSchema } from './auth.schemas.js';

const valid = { name: 'Ali Khan', email: 'Ali@Example.com ', password: 'correct-horse' };

describe('signUpSchema', () => {
  it('lowercases and trims the email, and defaults the role to DONOR', () => {
    const out = signUpSchema.parse(valid);
    expect(out.email).toBe('ali@example.com');
    expect(out.role).toBe('DONOR');
  });

  it.each([
    ['0300 1234567', '+923001234567'],
    ['0300-1234567', '+923001234567'],
    ['+923451234567', '+923451234567'],
  ])('normalises phone %s to %s', (input, expected) => {
    expect(signUpSchema.parse({ ...valid, phone: input }).phone).toBe(expected);
  });

  it.each(['051-1234567', '+12025550123', '0300123'])('rejects phone %s', (phone) => {
    expect(signUpSchema.safeParse({ ...valid, phone }).success).toBe(false);
  });

  it('rejects short passwords', () => {
    expect(signUpSchema.safeParse({ ...valid, password: 'short' }).success).toBe(false);
  });

  it.each(['ADMIN', 'HOSPITAL'])('does not let anyone sign up as %s', (role) => {
    expect(signUpSchema.safeParse({ ...valid, role }).success).toBe(false);
  });

  it('rejects unknown fields such as verifiedAt', () => {
    expect(signUpSchema.safeParse({ ...valid, verifiedAt: '2026-01-01' }).success).toBe(false);
  });
});

describe('logInSchema', () => {
  it('accepts any non-empty password, so a wrong one gets the same answer as a short one', () => {
    expect(logInSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
  });
});
