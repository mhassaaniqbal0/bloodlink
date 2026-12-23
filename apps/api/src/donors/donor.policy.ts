import { Policy, type PolicyBefore } from '@nestjs/authorization';
import { isPerson, type AuthUser } from '../auth/auth-user.js';

@Policy()
export class DonorPolicy implements PolicyBefore<AuthUser> {
  before(user: AuthUser | null) {
    return user?.role === 'ADMIN' ? true : undefined;
  }

  /** Anyone except a hospital can become a donor and manage their own profile. */
  manageOwnProfile(user: AuthUser | null) {
    return isPerson(user);
  }
}
