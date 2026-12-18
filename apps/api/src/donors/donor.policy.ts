import { Policy, type PolicyBefore } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-user.js';

@Policy()
export class DonorPolicy implements PolicyBefore<AuthUser> {
  before(user: AuthUser | null) {
    return user?.role === 'ADMIN' ? true : undefined;
  }

  /** Donor accounts manage their own donor profile. */
  manageOwnProfile(user: AuthUser | null) {
    return user?.role === 'DONOR';
  }
}
