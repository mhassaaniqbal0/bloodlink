import { Module } from '@nestjs/common';
import { DonorPolicy } from './donor.policy.js';
import { DonorsController } from './donors.controller.js';
import { DonorsService } from './donors.service.js';

@Module({
  controllers: [DonorsController],
  providers: [DonorsService, DonorPolicy],
})
export class DonorsModule {}
