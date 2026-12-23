import type { AuthUser } from '../auth/auth-user.js';
import { UserPolicy } from './user.policy.js';

const user = (role: AuthUser['role']): AuthUser => ({
  id: 'u1', name: 'Test', email: 't@example.com', phone: null, role, verifiedAt: null, createdAt: new Date(), demo: false,
});

describe('UserPolicy', () => {
  const policy = new UserPolicy();

  it('lets admins do anything', () => {
    expect(policy.before(user('ADMIN'))).toBe(true);
  });

  it.each(['DONOR', 'REQUESTER', 'HOSPITAL'] as const)('leaves %s to the ability, which denies listing users', (role) => {
    expect(policy.before(user(role))).toBeUndefined();
    expect(policy.list(user(role))).toBe(false);
  });

  it('denies guests', () => {
    expect(policy.before(null)).toBeUndefined();
    expect(policy.list(null)).toBe(false);
  });
});
