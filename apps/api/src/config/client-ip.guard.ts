import { isIP } from 'node:net';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Env } from './env.js';

/**
 * Rate limits per visitor. Behind a hosting proxy every request seems to come
 * from the proxy, so all visitors would share one limit. CLIENT_IP_HEADER
 * names the header in which the proxy puts the visitor's real address.
 *
 * Only name a header the proxy always sets itself (Cloudflare's
 * `cf-connecting-ip`, for example). Visitors can add their own entries to
 * `x-forwarded-for`, so trusting that would let them dodge the limits.
 */
@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  @Inject(ConfigService)
  private readonly config!: ConfigService<Env, true>;

  protected override getTracker(req: {
    ip: string;
    headers: Record<string, string | string[] | undefined>;
  }): Promise<string> {
    const name = this.config.get('CLIENT_IP_HEADER', { infer: true });
    const value = name ? req.headers[name] : undefined;
    const ip = typeof value === 'string' && isIP(value) ? value : req.ip;
    return super.getTracker({ ip });
  }
}
