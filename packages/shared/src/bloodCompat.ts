export const BLOOD_GROUPS = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'] as const;

export type BloodGroup = (typeof BLOOD_GROUPS)[number];

/**
 * Red blood cell compatibility: for each recipient group, the donor groups
 * that can safely give to them.
 */
const COMPATIBLE_DONORS: Record<BloodGroup, readonly BloodGroup[]> = {
  'O-': ['O-'],
  'O+': ['O-', 'O+'],
  'A-': ['O-', 'A-'],
  'A+': ['O-', 'O+', 'A-', 'A+'],
  'B-': ['O-', 'B-'],
  'B+': ['O-', 'O+', 'B-', 'B+'],
  'AB-': ['O-', 'A-', 'B-', 'AB-'],
  'AB+': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
};

export function isBloodGroup(value: string): value is BloodGroup {
  return (BLOOD_GROUPS as readonly string[]).includes(value);
}

/** Donor groups that can give to a patient of the given group. */
export function compatibleDonorGroups(recipient: BloodGroup): readonly BloodGroup[] {
  return COMPATIBLE_DONORS[recipient];
}

export function canDonateTo(donor: BloodGroup, recipient: BloodGroup): boolean {
  return COMPATIBLE_DONORS[recipient].includes(donor);
}
