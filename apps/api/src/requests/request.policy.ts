import { Policy, type PolicyBefore } from '@nestjs/authorization';
import { isPerson, type AuthUser } from '../auth/auth-user.js';

@Policy()
export class RequestPolicy implements PolicyBefore<AuthUser> {
  before(user: AuthUser | null) {
    return user?.role === 'ADMIN' ? true : undefined;
  }

  /** People and hospitals post requests. Managing one also needs to be its owner, which the service checks. */
  post(user: AuthUser | null) {
    return isPerson(user) || user?.role === 'HOSPITAL';
  }

  /** People see the requests they were matched to as donors, and pledge to them. The service checks the match. */
  respond(user: AuthUser | null) {
    return isPerson(user);
  }
}
