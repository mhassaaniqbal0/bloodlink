import { z } from 'zod';
import { BLOOD_GROUPS } from '@bloodlink/shared';
import { pakistaniPhone } from '../auth/auth.schemas.js';
import { PAKISTAN_BOUNDS } from '../donors/donor.schemas.js';

export const REQUEST_DURATIONS_HOURS = [6, 12, 24, 48] as const;
export const URGENCIES = ['NORMAL', 'URGENT', 'CRITICAL'] as const;

export const createRequestSchema = z.strictObject({
  patientName: z.string().trim().min(2, 'Enter the patient’s name').max(80),
  bloodGroup: z.enum(BLOOD_GROUPS, 'Choose the patient’s blood group'),
  unitsNeeded: z
    .number()
    .int()
    .min(1, 'At least 1 unit')
    .max(10, 'At most 10 units per request'),
  hospitalName: z.string().trim().min(2, 'Enter the hospital').max(120),
  city: z.string().trim().min(2, 'Enter the city').max(60),
  location: z.strictObject(
    {
      lat: z.number().min(PAKISTAN_BOUNDS.minLat).max(PAKISTAN_BOUNDS.maxLat),
      lng: z.number().min(PAKISTAN_BOUNDS.minLng).max(PAKISTAN_BOUNDS.maxLng),
    },
    'Pin the hospital on the map (inside Pakistan)',
  ),
  /** Shared only with donors who pledge. */
  contactPhone: pakistaniPhone,
  urgency: z.enum(URGENCIES).default('URGENT'),
  note: z.string().trim().max(500).optional(),
  expiresInHours: z
    .number()
    .refine(
      (h) => (REQUEST_DURATIONS_HOURS as readonly number[]).includes(h),
      'Choose 6, 12, 24 or 48 hours',
    )
    .default(24),
});
export type CreateRequestInput = z.infer<typeof createRequestSchema>;

export const requestIdSchema = z.uuid('Unknown request');
export const pledgeIdSchema = z.uuid('Unknown pledge');
