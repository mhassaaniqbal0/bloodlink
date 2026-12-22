import { Injectable } from '@nestjs/common';
import {
  compatibleDonorGroups,
  findWithWideningRadius,
  MAX_DONOR_AGE,
  MIN_DAYS_BETWEEN_DONATIONS,
  MIN_DONOR_AGE,
  targetDonorCount,
  type BloodGroup,
} from '@bloodlink/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { toDbBloodGroup } from '../donors/blood-group.js';

/** Upper bound on donors alerted for one request, whatever the radius. */
export const MAX_ALERTED_DONORS = 50;

export interface MatchQuery {
  bloodGroup: BloodGroup;
  unitsNeeded: number;
  location: { lat: number; lng: number };
  /** The requester is never matched to their own request. */
  excludeUserId: string;
  now: Date;
}

export interface MatchedDonor {
  userId: string;
  distanceKm: number;
}

/**
 * Finds donors to alert for a request: compatible blood group, eligible today
 * (alerts on, 18–60, no donation in the last 90 days), and close enough, both
 * for the search radius and for the donor's own alert radius. Nearest first.
 *
 * The search starts at 5 km and widens to 10 and 25 km until it has
 * `targetDonorCount(unitsNeeded)` donors (3 per unit).
 *
 * These SQL conditions mirror `checkEligibility` and `compatibleDonorGroups`
 * in @bloodlink/shared; the e2e tests check the two agree.
 */
@Injectable()
export class DonorMatchingService {
  constructor(private readonly prisma: PrismaService) {}

  async findMatches(
    q: MatchQuery,
  ): Promise<{ radiusKm: number; donors: MatchedDonor[] }> {
    const groups = compatibleDonorGroups(q.bloodGroup).map(toDbBloodGroup);
    const target = targetDonorCount(q.unitsNeeded);
    const { radiusKm, results } = await findWithWideningRadius(target, (r) =>
      this.within(q, groups, r),
    );
    return { radiusKm, donors: results };
  }

  private async within(
    q: MatchQuery,
    groups: string[],
    radiusKm: number,
  ): Promise<MatchedDonor[]> {
    const rows = await this.prisma.$queryRaw<
      { userId: string; distanceKm: number }[]
    >`
      WITH here AS (SELECT ST_SetSRID(ST_MakePoint(${q.location.lng}, ${q.location.lat}), 4326)::geography AS point)
      SELECT d."userId", ST_Distance(d."location", here.point) / 1000 AS "distanceKm"
      FROM "DonorProfile" d, here
      WHERE d."bloodGroup" = ANY(${groups}::"BloodGroup"[])
        AND d."available"
        AND d."userId" <> ${q.excludeUserId}
        AND d."dateOfBirth" <= (${q.now}::timestamptz AT TIME ZONE 'UTC')::date - make_interval(years => ${MIN_DONOR_AGE}::int)
        AND d."dateOfBirth" > (${q.now}::timestamptz AT TIME ZONE 'UTC')::date - make_interval(years => ${MAX_DONOR_AGE + 1}::int)
        AND (d."lastDonationAt" IS NULL
             OR d."lastDonationAt" <= (${q.now}::timestamptz AT TIME ZONE 'UTC') - make_interval(days => ${MIN_DAYS_BETWEEN_DONATIONS}::int))
        AND ST_DWithin(d."location", here.point, ${radiusKm * 1000})
        AND ST_DWithin(d."location", here.point, d."notifyRadiusKm" * 1000)
      ORDER BY "distanceKm"
      LIMIT ${MAX_ALERTED_DONORS}`;
    return rows.map((r) => ({
      userId: r.userId,
      distanceKm: Number(r.distanceKm),
    }));
  }
}
