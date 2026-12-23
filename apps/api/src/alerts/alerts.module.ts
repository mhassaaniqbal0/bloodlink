import { Module } from '@nestjs/common';
import { AlertsService } from './alerts.service.js';
import { EmailService } from './email.service.js';
import { PushController } from './push.controller.js';
import { PushService } from './push.service.js';

@Module({
  controllers: [PushController],
  providers: [AlertsService, PushService, EmailService],
  exports: [AlertsService],
})
export class AlertsModule {}
