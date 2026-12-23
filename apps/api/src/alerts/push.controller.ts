import { Body, Controller, Delete, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-user.js';
import {
  pushSubscriptionSchema,
  removeSubscriptionSchema,
  type PushSubscriptionInput,
  type RemoveSubscriptionInput,
} from './push.schemas.js';
import { PushService } from './push.service.js';

@Controller('push')
export class PushController {
  constructor(private readonly push: PushService) {}

  /** The public key browsers subscribe with. `publicKey` is null when push alerts are switched off. */
  @Public()
  @Get('key')
  key() {
    return { publicKey: this.push.publicKey };
  }

  /** Switches alerts on for this device. */
  @Can.Anyone()
  @Post('subscriptions')
  @HttpCode(204)
  async subscribe(
    @CurrentUser() user: AuthUser,
    @Body({ schema: pushSubscriptionSchema }) body: PushSubscriptionInput,
  ) {
    await this.push.saveSubscription(user.id, body);
  }

  /** Switches alerts off for this device (also called on logout). */
  @Can.Anyone()
  @Delete('subscriptions')
  @HttpCode(204)
  async unsubscribe(
    @CurrentUser() user: AuthUser,
    @Body({ schema: removeSubscriptionSchema }) body: RemoveSubscriptionInput,
  ) {
    await this.push.removeSubscription(user.id, body.endpoint);
  }
}
