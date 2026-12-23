import type { Role, User } from '@prisma/client';

/** The signed-in user as the API sees it: never includes the password hash. */
export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  verifiedAt: Date | null;
  createdAt: Date;
  /** In a visitor's temporary demo, not a real account. */
  demo: boolean;
}

/**
 * A person's account, as opposed to a hospital's. Any person can both donate and
 * request blood: DONOR or REQUESTER only records what they signed up for first.
 */
export const isPerson = (user: AuthUser | null): boolean =>
  user?.role === 'DONOR' || user?.role === 'REQUESTER';

export function toAuthUser(user: User): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    verifiedAt: user.verifiedAt,
    createdAt: user.createdAt,
    demo: user.demoGroup !== null,
  };
}

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
  }
}
