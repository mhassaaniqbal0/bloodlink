import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module.js';
import { DemoController } from '../demo/demo.controller.js';
import { DemoService } from '../demo/demo.service.js';
import { LiveModule } from '../live/live.module.js';
import { DonorMatchingService } from './donor-matching.service.js';
import { LateDonorsService } from './late-donors.service.js';
import { RequestExpiryService } from './request-expiry.service.js';
import { RequestPolicy } from './request.policy.js';
import { RequestsController } from './requests.controller.js';
import { RequestsService } from './requests.service.js';

@Module({
  imports: [LiveModule, AlertsModule],
  controllers: [RequestsController, DemoController],
  providers: [
    RequestsService,
    DonorMatchingService,
    RequestExpiryService,
    LateDonorsService,
    RequestPolicy,
    DemoService,
  ],
  exports: [LateDonorsService],
})
export class RequestsModule {}
