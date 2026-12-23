import type { AuthUser } from '../auth/auth-user.js';
import { DonorPolicy } from '../donors/donor.policy.js';
import { RequestPolicy } from './request.policy.js';

const user = (role: AuthUser['role']): AuthUser => ({
  id: 'u1',
  name: 'Test',
  email: 't@example.com',
  phone: null,
  role,
  verifiedAt: null,
  createdAt: new Date(),
  demo: false,
});

describe('who can request and donate', () => {
  const requests = new RequestPolicy();
  const donors = new DonorPolicy();

  it.each(['DONOR', 'REQUESTER'] as const)('lets a %s do both', (role) => {
    expect(requests.post(user(role))).toBe(true);
    expect(requests.respond(user(role))).toBe(true);
    expect(donors.manageOwnProfile(user(role))).toBe(true);
  });

  it('lets a hospital request, but not donate', () => {
    expect(requests.post(user('HOSPITAL'))).toBe(true);
    expect(requests.respond(user('HOSPITAL'))).toBe(false);
    expect(donors.manageOwnProfile(user('HOSPITAL'))).toBe(false);
  });

  it('denies guests', () => {
    expect(requests.post(null)).toBe(false);
    expect(requests.respond(null)).toBe(false);
    expect(donors.manageOwnProfile(null)).toBe(false);
  });
});
