import { Body, Controller, Get, Patch, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-user.js';
import { DonorPolicy } from './donor.policy.js';
import {
  availabilitySchema,
  donorProfileSchema,
  type AvailabilityInput,
  type DonorProfileInput,
} from './donor.schemas.js';
import { DonorsService } from './donors.service.js';

@Can(DonorPolicy, 'manageOwnProfile')
@Controller('donors/me')
export class DonorsController {
  constructor(private readonly donors: DonorsService) {}

  /** The signed-in donor's profile and whether they can donate today. 404 until set up. */
  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.donors.getMine(user.id);
  }

  /** Creates or updates the profile (onboarding and later edits). */
  @Put()
  save(@CurrentUser() user: AuthUser, @Body({ schema: donorProfileSchema }) body: DonorProfileInput) {
    return this.donors.saveMine(user.id, body);
  }

  /** Pause or resume receiving blood requests. */
  @Patch('availability')
  setAvailability(@CurrentUser() user: AuthUser, @Body({ schema: availabilitySchema }) body: AvailabilityInput) {
    return this.donors.setAvailability(user.id, body.available);
  }
}
