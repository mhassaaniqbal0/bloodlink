import { Module } from '@nestjs/common';
import { DonorMatchingService } from './donor-matching.service.js';
import { RequestPolicy } from './request.policy.js';
import { RequestsController } from './requests.controller.js';
import { RequestsService } from './requests.service.js';

@Module({
  controllers: [RequestsController],
  providers: [RequestsService, DonorMatchingService, RequestPolicy],
})
export class RequestsModule {}
