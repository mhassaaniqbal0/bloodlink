import { describe, expect, it } from 'vitest';
import { BLOOD_GROUPS, canDonateTo, compatibleDonorGroups, isBloodGroup } from './bloodCompat.js';

describe('blood compatibility', () => {
  it('O- is the universal donor', () => {
    for (const recipient of BLOOD_GROUPS) expect(canDonateTo('O-', recipient)).toBe(true);
  });

  it('AB+ is the universal recipient', () => {
    expect([...compatibleDonorGroups('AB+')].sort()).toEqual([...BLOOD_GROUPS].sort());
  });

  it('B+ patients can receive from O-, O+, B-, B+ only', () => {
    expect([...compatibleDonorGroups('B+')].sort()).toEqual(['B+', 'B-', 'O+', 'O-']);
    expect(canDonateTo('A+', 'B+')).toBe(false);
    expect(canDonateTo('AB+', 'B+')).toBe(false);
  });

  it('Rh-negative patients never receive Rh-positive blood', () => {
    for (const recipient of BLOOD_GROUPS.filter((g) => g.endsWith('-'))) {
      for (const donor of compatibleDonorGroups(recipient)) expect(donor.endsWith('-')).toBe(true);
    }
  });

  it('every group can receive its own type', () => {
    for (const group of BLOOD_GROUPS) expect(canDonateTo(group, group)).toBe(true);
  });

  it('validates blood group strings', () => {
    expect(isBloodGroup('A+')).toBe(true);
    expect(isBloodGroup('A')).toBe(false);
    expect(isBloodGroup('ab+')).toBe(false);
  });
});
