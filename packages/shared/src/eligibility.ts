export const MIN_DAYS_BETWEEN_DONATIONS = 90;
export const MIN_DONOR_AGE = 18;
export const MAX_DONOR_AGE = 60;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface DonorEligibilityInput {
  dateOfBirth: Date;
  lastDonationAt: Date | null;
  available: boolean;
}

export type IneligibleReason = 'unavailable' | 'too-young' | 'too-old' | 'donated-recently';

export type EligibilityResult =
  | { eligible: true }
  | { eligible: false; reason: IneligibleReason; eligibleFrom?: Date };

/** Age in whole years on the given date. */
export function ageOn(dateOfBirth: Date, on: Date): number {
  let age = on.getUTCFullYear() - dateOfBirth.getUTCFullYear();
  const birthdayPassed =
    on.getUTCMonth() > dateOfBirth.getUTCMonth() ||
    (on.getUTCMonth() === dateOfBirth.getUTCMonth() && on.getUTCDate() >= dateOfBirth.getUTCDate());
  if (!birthdayPassed) age -= 1;
  return age;
}

/** First date the donor may give blood again, or null if they never have. */
export function nextEligibleDate(lastDonationAt: Date | null): Date | null {
  if (!lastDonationAt) return null;
  return new Date(lastDonationAt.getTime() + MIN_DAYS_BETWEEN_DONATIONS * DAY_MS);
}

export function checkEligibility(donor: DonorEligibilityInput, now: Date = new Date()): EligibilityResult {
  if (!donor.available) return { eligible: false, reason: 'unavailable' };

  const age = ageOn(donor.dateOfBirth, now);
  if (age < MIN_DONOR_AGE) return { eligible: false, reason: 'too-young' };
  if (age > MAX_DONOR_AGE) return { eligible: false, reason: 'too-old' };

  const eligibleFrom = nextEligibleDate(donor.lastDonationAt);
  if (eligibleFrom && eligibleFrom.getTime() > now.getTime()) {
    return { eligible: false, reason: 'donated-recently', eligibleFrom };
  }
  return { eligible: true };
}
