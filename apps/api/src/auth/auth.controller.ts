import { Body, Controller, HttpCode, Post, UnauthorizedException } from '@nestjs/common';
import { Public, TokenService } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from './auth-user.js';
import {
  logInSchema,
  refreshSchema,
  signUpSchema,
  type LogInInput,
  type RefreshInput,
  type SignUpInput,
} from './auth.schemas.js';
import { CredentialsService } from './credentials.service.js';
import { TokenRefreshService } from './token-refresh.service.js';

/** Sign-up and login are limited to 5 attempts a minute per IP, against password guessing. */
const STRICT = { default: { limit: 5, ttl: 60_000 } };

@Public()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly credentials: CredentialsService,
    private readonly tokens: TokenService,
    private readonly refreshes: TokenRefreshService,
  ) {}

  /** Creates an account and signs it in. */
  @Throttle(STRICT)
  @Post('signup')
  async signUp(@Body({ schema: signUpSchema }) body: SignUpInput) {
    const user = await this.credentials.register(body);
    return this.signIn(user);
  }

  @Throttle(STRICT)
  @Post('login')
  @HttpCode(200)
  async logIn(@Body({ schema: logInSchema }) body: LogInInput) {
    const user = await this.credentials.verify(body.email, body.password);
    if (!user) throw new UnauthorizedException('Invalid email or password');
    return this.signIn(user);
  }

  /**
   * Swaps a refresh token for a new pair. Each refresh token works once: an
   * unknown, expired or already-used one gets 401, and reusing one signs out
   * every device that shares it. The exception is a replacement that never
   * arrived (see TokenRefreshService).
   */
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body({ schema: refreshSchema }) body: RefreshInput) {
    return this.refreshes.refresh(body.refreshToken);
  }

  /** Signs this device out. Always 204, so it doesn't reveal whether a token was valid. */
  @Post('logout')
  @HttpCode(204)
  async logOut(@Body({ schema: refreshSchema }) body: RefreshInput) {
    await this.tokens.revoke(body.refreshToken);
  }

  private async signIn(user: AuthUser) {
    const tokens = await this.tokens.issue(user.id, {
      method: 'password',
      claims: { amr: ['pwd'] },
    });
    return { user, ...tokens };
  }
}
