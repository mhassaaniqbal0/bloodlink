import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-user.js';
import { RequestPolicy } from './request.policy.js';
import {
  createRequestSchema,
  pledgeIdSchema,
  requestIdSchema,
  type CreateRequestInput,
} from './request.schemas.js';
import { RequestsService } from './requests.service.js';

@Controller('requests')
export class RequestsController {
  constructor(private readonly requests: RequestsService) {}

  /** Post a request; returns it with how many donors were alerted. */
  @Can(RequestPolicy, 'post')
  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createRequestSchema }) body: CreateRequestInput,
  ) {
    return this.requests.create(user, body);
  }

  /** The requests the signed-in user posted. */
  @Can(RequestPolicy, 'post')
  @Get('mine')
  listOwn(@CurrentUser() user: AuthUser) {
    return this.requests.listOwn(user);
  }

  /** Requests the signed-in donor was alerted for. */
  @Can(RequestPolicy, 'respond')
  @Get('nearby')
  listForDonor(@CurrentUser() user: AuthUser) {
    return this.requests.listForDonor(user);
  }

  /** One request, for its requester or a donor alerted for it (404 for anyone else). */
  @Can.Anyone()
  @Get(':id')
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: requestIdSchema }) id: string,
  ) {
    return this.requests.getForUser(user, id);
  }

  @Can(RequestPolicy, 'respond')
  @Post(':id/pledge')
  @HttpCode(200)
  pledge(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: requestIdSchema }) id: string,
  ) {
    return this.requests.pledge(user, id);
  }

  @Can(RequestPolicy, 'respond')
  @Delete(':id/pledge')
  withdraw(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: requestIdSchema }) id: string,
  ) {
    return this.requests.withdraw(user, id);
  }

  /** The requester confirms this donor gave blood. */
  @Can(RequestPolicy, 'post')
  @Post(':id/pledges/:pledgeId/donated')
  @HttpCode(200)
  markDonated(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: requestIdSchema }) id: string,
    @Param('pledgeId', { schema: pledgeIdSchema }) pledgeId: string,
  ) {
    return this.requests.markDonated(user, id, pledgeId);
  }

  @Can(RequestPolicy, 'post')
  @Post(':id/cancel')
  @HttpCode(200)
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: requestIdSchema }) id: string,
  ) {
    return this.requests.cancel(user, id);
  }
}
