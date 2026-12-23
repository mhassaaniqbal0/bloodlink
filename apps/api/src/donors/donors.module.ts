import { Module } from '@nestjs/common';
import { RequestsModule } from '../requests/requests.module.js';
import { DonorPolicy } from './donor.policy.js';
import { DonorsController } from './donors.controller.js';
import { DonorsService } from './donors.service.js';

@Module({
  imports: [RequestsModule],
  controllers: [DonorsController],
  providers: [DonorsService, DonorPolicy],
})
export class DonorsModule {}
