import { z } from 'zod';
import { ageOn, BLOOD_GROUPS, MAX_DONOR_AGE, MIN_DONOR_AGE } from '@bloodlink/shared';
import { pakistaniPhone } from '../auth/auth.schemas.js';

/** Rough bounding box of Pakistan: keeps obviously wrong map pins out. */
export const PAKISTAN_BOUNDS = { minLat: 23.5, maxLat: 37.1, minLng: 60.8, maxLng: 77.9 } as const;

export const NOTIFY_RADII_KM = [5, 10, 25, 50] as const;

/** A calendar date "YYYY-MM-DD", as a Date at UTC midnight. */
const isoDate = z.iso.date().transform((d) => new Date(`${d}T00:00:00Z`));

export const donorProfileSchema = z
  .strictObject({
    bloodGroup: z.enum(BLOOD_GROUPS, 'Choose your blood group'),
    dateOfBirth: isoDate,
    lastDonationAt: isoDate.nullable().default(null),
    city: z.string().trim().min(2, 'Enter your city').max(60),
    /** Shared with a requester only after the donor pledges to their request. */
    phone: pakistaniPhone,
    location: z.strictObject({
      lat: z.number().min(PAKISTAN_BOUNDS.minLat).max(PAKISTAN_BOUNDS.maxLat),
      lng: z.number().min(PAKISTAN_BOUNDS.minLng).max(PAKISTAN_BOUNDS.maxLng),
    }, 'Pick your location on the map (inside Pakistan)'),
    notifyRadiusKm: z
      .number()
      .refine((r) => (NOTIFY_RADII_KM as readonly number[]).includes(r), 'Choose 5, 10, 25 or 50 km')
      .default(10),
    available: z.boolean().default(true),
  })
  .superRefine((p, ctx) => {
    const now = new Date();
    const age = ageOn(p.dateOfBirth, now);
    if (age < MIN_DONOR_AGE || age > MAX_DONOR_AGE) {
      ctx.addIssue({
        code: 'custom',
        path: ['dateOfBirth'],
        message: `Donors must be ${MIN_DONOR_AGE}–${MAX_DONOR_AGE} years old`,
      });
    }
    if (p.lastDonationAt) {
      if (p.lastDonationAt > now) {
        ctx.addIssue({ code: 'custom', path: ['lastDonationAt'], message: 'Last donation cannot be in the future' });
      } else if (p.lastDonationAt < p.dateOfBirth) {
        ctx.addIssue({ code: 'custom', path: ['lastDonationAt'], message: 'Last donation must be after your date of birth' });
      }
    }
  });
export type DonorProfileInput = z.infer<typeof donorProfileSchema>;

export const availabilitySchema = z.strictObject({ available: z.boolean() });
export type AvailabilityInput = z.infer<typeof availabilitySchema>;
