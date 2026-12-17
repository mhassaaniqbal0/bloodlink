import { Injectable } from '@nestjs/common';
import { AuthenticationRegistry, JwtBearerProvider, type JwtClaims } from '@nestjs/authentication';
import type { AuthUser } from './auth-user.js';
import { CredentialsService } from './credentials.service.js';

/** Accepts `Authorization: Bearer <access token>` and loads the user it names. */
@Injectable()
export class JwtAuth extends JwtBearerProvider<AuthUser> {
  constructor(
    private readonly credentials: CredentialsService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  /** A deleted user's token is rejected. */
  validate({ sub }: JwtClaims) {
    return sub ? this.credentials.findById(sub) : null;
  }
}
