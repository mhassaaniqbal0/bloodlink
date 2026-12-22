import { Module } from '@nestjs/common';
import { LiveModule } from '../live/live.module.js';
import { DonorMatchingService } from './donor-matching.service.js';
import { RequestExpiryService } from './request-expiry.service.js';
import { RequestPolicy } from './request.policy.js';
import { RequestsController } from './requests.controller.js';
import { RequestsService } from './requests.service.js';

@Module({
  imports: [LiveModule],
  controllers: [RequestsController],
  providers: [
    RequestsService,
    DonorMatchingService,
    RequestExpiryService,
    RequestPolicy,
  ],
})
export class RequestsModule {}
