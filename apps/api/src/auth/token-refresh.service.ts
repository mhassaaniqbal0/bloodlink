import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { TokenService, type TokenPair } from '@nestjs/authentication';
import { PrismaRefreshTokenStore } from './prisma-refresh-token.store.js';

/**
 * Refresh tokens work once, and reusing one normally means it was stolen. But
 * a page that closes mid-refresh never receives its new token, and comes back
 * with the old one. Two cases are therefore allowed:
 *
 * - The same token sent twice at the same moment (a quick reload) gets the same answer.
 * - The last spent token works again while its replacement has never been used.
 *   The replacement is then cancelled, so if both really are in use, whoever
 *   comes second is caught and the device is signed out.
 */
@Injectable()
export class TokenRefreshService {
  private readonly inFlight = new Map<string, Promise<TokenPair>>();

  constructor(
    private readonly tokens: TokenService,
    private readonly store: PrismaRefreshTokenStore,
  ) {}

  refresh(refreshToken: string): Promise<TokenPair> {
    // The id the library stores tokens under.
    const id = createHash('sha256').update(refreshToken).digest('base64url');
    let pending = this.inFlight.get(id);
    if (!pending) {
      pending = this.run(id, refreshToken).finally(() =>
        this.inFlight.delete(id),
      );
      this.inFlight.set(id, pending);
    }
    return pending;
  }

  private async run(id: string, refreshToken: string): Promise<TokenPair> {
    await this.store.restoreIfReplacementUnused(id);
    return this.tokens.refresh(refreshToken);
  }
}
