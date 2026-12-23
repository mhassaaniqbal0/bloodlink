import { Body, Controller, Get, Patch, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-user.js';
import { LateDonorsService } from '../requests/late-donors.service.js';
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
  constructor(
    private readonly donors: DonorsService,
    private readonly lateDonors: LateDonorsService,
  ) {}

  /** The signed-in donor's profile and whether they can donate today. 404 until set up. */
  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.donors.getMine(user.id);
  }

  /** Creates or updates the profile (onboarding and later edits), then matches it to requests that are already open. */
  @Put()
  async save(@CurrentUser() user: AuthUser, @Body({ schema: donorProfileSchema }) body: DonorProfileInput) {
    const profile = await this.donors.saveMine(user.id, body);
    await this.lateDonors.matchDonor(user.id);
    return profile;
  }

  /** Pause or resume receiving blood requests. Resuming catches up on open ones. */
  @Patch('availability')
  async setAvailability(@CurrentUser() user: AuthUser, @Body({ schema: availabilitySchema }) body: AvailabilityInput) {
    const profile = await this.donors.setAvailability(user.id, body.available);
    if (body.available) await this.lateDonors.matchDonor(user.id);
    return profile;
  }
}
