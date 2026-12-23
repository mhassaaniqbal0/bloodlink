import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  BLOOD_GROUPS,
  compatibleDonorGroups,
  findWithWideningRadius,
  MAX_DONOR_AGE,
  MIN_DAYS_BETWEEN_DONATIONS,
  MIN_DONOR_AGE,
  SEARCH_RADII_KM,
  targetDonorCount,
  type BloodGroup,
} from '@bloodlink/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { fromDbBloodGroup, toDbBloodGroup } from '../donors/blood-group.js';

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

/** Donor `d` can give today: alerts on, 18–60, and no donation in the last 90 days. */
const canDonate = (now: Date) => Prisma.sql`
  d."available"
  AND d."dateOfBirth" <= (${now}::timestamptz AT TIME ZONE 'UTC')::date - make_interval(years => ${MIN_DONOR_AGE}::int)
  AND d."dateOfBirth" > (${now}::timestamptz AT TIME ZONE 'UTC')::date - make_interval(years => ${MAX_DONOR_AGE + 1}::int)
  AND (d."lastDonationAt" IS NULL
       OR d."lastDonationAt" <= (${now}::timestamptz AT TIME ZONE 'UTC') - make_interval(days => ${MIN_DAYS_BETWEEN_DONATIONS}::int))`;

/**
 * Finds donors to alert for a request: compatible blood group, eligible today
 * (alerts on, 18–60, no donation in the last 90 days), and close enough, both
 * for the search radius and for the donor's own alert radius. Nearest first.
 *
 * Donors and requests in a visitor's demo only match others in the same demo,
 * and real ones only match real ones.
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

  /**
   * The other way round: open requests this donor could help with and was not
   * matched to yet. Same rules, up to the largest search radius.
   */
  async findOpenRequestsFor(
    donorId: string,
    now: Date,
  ): Promise<{ requestId: string; distanceKm: number }[]> {
    const donor = await this.prisma.donorProfile.findUnique({
      where: { userId: donorId },
      select: { bloodGroup: true },
    });
    if (!donor) return [];
    const canHelp = BLOOD_GROUPS.filter((g) =>
      compatibleDonorGroups(g).includes(fromDbBloodGroup(donor.bloodGroup)),
    ).map(toDbBloodGroup);
    const maxMeters = Math.max(...SEARCH_RADII_KM) * 1000;
    const rows = await this.prisma.$queryRaw<
      { requestId: string; distanceKm: number }[]
    >`
      SELECT r."id" AS "requestId", ST_Distance(d."location", r."location") / 1000 AS "distanceKm"
      FROM "DonorProfile" d JOIN "BloodRequest" r ON r."requesterId" <> d."userId"
        JOIN "User" du ON du."id" = d."userId"
        JOIN "User" ru ON ru."id" = r."requesterId" AND ru."demoGroup" IS NOT DISTINCT FROM du."demoGroup"
      WHERE d."userId" = ${donorId}
        AND ${canDonate(now)}
        AND r."status" = 'OPEN'
        AND r."expiresAt" > (${now}::timestamptz AT TIME ZONE 'UTC')
        AND r."bloodGroup" = ANY(${canHelp}::"BloodGroup"[])
        AND ST_DWithin(d."location", r."location", ${maxMeters})
        AND ST_DWithin(d."location", r."location", d."notifyRadiusKm" * 1000)
        AND NOT EXISTS (SELECT 1 FROM "RequestMatch" m WHERE m."requestId" = r."id" AND m."donorId" = d."userId")
      ORDER BY "distanceKm"
      LIMIT 50`;
    return rows.map((r) => ({
      requestId: r.requestId,
      distanceKm: Number(r.distanceKm),
    }));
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
      FROM here, "DonorProfile" d JOIN "User" du ON du."id" = d."userId"
      WHERE d."bloodGroup" = ANY(${groups}::"BloodGroup"[])
        AND d."userId" <> ${q.excludeUserId}
        AND du."demoGroup" IS NOT DISTINCT FROM (SELECT "demoGroup" FROM "User" WHERE "id" = ${q.excludeUserId})
        AND ${canDonate(q.now)}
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
