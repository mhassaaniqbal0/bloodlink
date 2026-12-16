import { describe, expect, it } from 'vitest';
import { ageOn, checkEligibility, nextEligibleDate } from './eligibility.js';

const now = new Date('2026-12-16T12:00:00Z');
const donor = (overrides: Partial<Parameters<typeof checkEligibility>[0]> = {}) => ({
  dateOfBirth: new Date('2000-05-10T00:00:00Z'),
  lastDonationAt: null,
  available: true,
  ...overrides,
});

describe('ageOn', () => {
  it('counts whole years and respects birthdays later in the year', () => {
    expect(ageOn(new Date('2000-12-17T00:00:00Z'), now)).toBe(25);
    expect(ageOn(new Date('2000-12-16T00:00:00Z'), now)).toBe(26);
  });
});

describe('checkEligibility', () => {
  it('accepts an available adult who has never donated', () => {
    expect(checkEligibility(donor(), now)).toEqual({ eligible: true });
  });

  it('rejects donors who paused availability', () => {
    expect(checkEligibility(donor({ available: false }), now)).toMatchObject({ eligible: false, reason: 'unavailable' });
  });

  it('rejects donors under 18 and over 60', () => {
    expect(checkEligibility(donor({ dateOfBirth: new Date('2009-01-01T00:00:00Z') }), now)).toMatchObject({ reason: 'too-young' });
    expect(checkEligibility(donor({ dateOfBirth: new Date('1960-01-01T00:00:00Z') }), now)).toMatchObject({ reason: 'too-old' });
  });

  it('rejects donors who gave blood less than 90 days ago and says when they can again', () => {
    const result = checkEligibility(donor({ lastDonationAt: new Date('2026-11-01T12:00:00Z') }), now);
    expect(result).toMatchObject({ eligible: false, reason: 'donated-recently' });
    if (!result.eligible) expect(result.eligibleFrom?.toISOString()).toBe('2027-01-30T12:00:00.000Z');
  });

  it('accepts donors exactly 90 days after their last donation', () => {
    const lastDonationAt = new Date('2026-09-17T12:00:00Z');
    expect(nextEligibleDate(lastDonationAt)?.toISOString()).toBe(now.toISOString());
    expect(checkEligibility(donor({ lastDonationAt }), now)).toEqual({ eligible: true });
  });
});
