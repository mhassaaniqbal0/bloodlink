import { Controller, Post } from '@nestjs/common';
import { Public, TokenService } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { DemoService } from './demo.service.js';

@Public()
@Controller('auth/demo')
export class DemoController {
  constructor(
    private readonly demo: DemoService,
    private readonly tokens: TokenService,
  ) {}

  /** Starts a private demo and signs the visitor in to it. */
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post()
  async start() {
    const user = await this.demo.start();
    const tokens = await this.tokens.issue(user.id, { method: 'demo' });
    return { user, ...tokens };
  }
}
