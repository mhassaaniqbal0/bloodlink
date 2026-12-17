import { Policy, type PolicyBefore } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-user.js';

/** Who may do what with user accounts. Admins may do everything. */
@Policy()
export class UserPolicy implements PolicyBefore<AuthUser> {
  before(user: AuthUser | null) {
    return user?.role === 'ADMIN' ? true : undefined;
  }

  /** Listing every account is for admins only (handled by `before`). */
  list(_user: AuthUser | null) {
    return false;
  }
}
