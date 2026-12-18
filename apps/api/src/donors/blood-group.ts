import type { BloodGroup as DbBloodGroup } from '@prisma/client';
import type { BloodGroup } from '@bloodlink/shared';

/** The API speaks "O-", "AB+"; the database enum can't contain + or -. */
const TO_DB: Record<BloodGroup, DbBloodGroup> = {
  'O-': 'O_NEG', 'O+': 'O_POS', 'A-': 'A_NEG', 'A+': 'A_POS',
  'B-': 'B_NEG', 'B+': 'B_POS', 'AB-': 'AB_NEG', 'AB+': 'AB_POS',
};

const FROM_DB = Object.fromEntries(Object.entries(TO_DB).map(([k, v]) => [v, k])) as Record<DbBloodGroup, BloodGroup>;

export const toDbBloodGroup = (group: BloodGroup): DbBloodGroup => TO_DB[group];
export const fromDbBloodGroup = (group: DbBloodGroup): BloodGroup => FROM_DB[group];
