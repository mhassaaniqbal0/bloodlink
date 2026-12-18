import { Policy, type PolicyBefore } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-user.js';

@Policy()
export class RequestPolicy implements PolicyBefore<AuthUser> {
  before(user: AuthUser | null) {
    return user?.role === 'ADMIN' ? true : undefined;
  }

  /** Requesters and hospitals post requests and manage their own. */
  post(user: AuthUser | null) {
    return user?.role === 'REQUESTER' || user?.role === 'HOSPITAL';
  }

  /** Donors see the requests they were alerted for, and pledge to them. */
  respond(user: AuthUser | null) {
    return user?.role === 'DONOR';
  }
}
