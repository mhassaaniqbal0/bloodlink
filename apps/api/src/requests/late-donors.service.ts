import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DONORS_PER_UNIT } from '@bloodlink/shared';
import { AlertsService } from '../alerts/alerts.service.js';
import { fromDbBloodGroup } from '../donors/blood-group.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  DonorMatchingService,
  type MatchedDonor,
} from './donor-matching.service.js';
import { acceptsPledges } from './request-status.js';
import { RequestsService } from './requests.service.js';

/**
 * Posting a request only reaches people who can donate at that moment. This
 * adds the ones who become available while it is still open.
 *
 * - `matchDonor`: right after someone sets up or edits their donor profile, or
 *   turns alerts back on.
 * - `topUpShortRequests`: every 30 minutes, for requests with fewer donors than
 *   they aim for. Also catches donors whose 90 days have just ended.
 */
@Injectable()
export class LateDonorsService {
  private readonly logger = new Logger(LateDonorsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly matching: DonorMatchingService,
    private readonly requests: RequestsService,
    private readonly alerts: AlertsService,
  ) {}

  /** Never throws: a problem here must not stop someone from saving their profile. */
  async matchDonor(donorId: string, now = new Date()): Promise<void> {
    try {
      const open = await this.matching.findOpenRequestsFor(donorId, now);
      for (const { requestId, distanceKm } of open)
        await this.add(requestId, [{ userId: donorId, distanceKm }], now);
    } catch (err) {
      this.logger.error(
        `Could not match donor ${donorId} to open requests: ${String(err)}`,
      );
    }
  }

  // Not more often: Neon only pauses (and stops using compute hours) after 5 minutes without queries.
  @Cron(CronExpression.EVERY_30_MINUTES, { name: 'top-up-requests' })
  async topUpShortRequests(now = new Date()): Promise<void> {
    const short = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT r."id" FROM "BloodRequest" r
      JOIN "User" u ON u."id" = r."requesterId" AND u."demoGroup" IS NULL -- demos get no new donors
      WHERE r."status" = 'OPEN' AND r."expiresAt" > (${now}::timestamptz AT TIME ZONE 'UTC')
        AND r."matchedDonors" < r."unitsNeeded" * ${DONORS_PER_UNIT}::int
      ORDER BY r."expiresAt"
      LIMIT 200`;
    for (const { id } of short) {
      try {
        await this.topUp(id, now);
      } catch (err) {
        this.logger.error(`Could not top up request ${id}: ${String(err)}`);
      }
    }
  }

  /** Searches again for one request. Returns how many donors were added. */
  async topUp(requestId: string, now = new Date()): Promise<number> {
    const [r] = await this.prisma.$queryRaw<
      {
        requesterId: string;
        bloodGroup: Parameters<typeof fromDbBloodGroup>[0];
        unitsNeeded: number;
        lat: number;
        lng: number;
      }[]
    >`
      SELECT "requesterId", "bloodGroup", "unitsNeeded",
             ST_Y("location"::geometry) AS "lat", ST_X("location"::geometry) AS "lng"
      FROM "BloodRequest" WHERE "id" = ${requestId}`;
    if (!r) return 0;
    const { donors } = await this.matching.findMatches({
      bloodGroup: fromDbBloodGroup(r.bloodGroup),
      unitsNeeded: r.unitsNeeded,
      location: { lat: Number(r.lat), lng: Number(r.lng) },
      excludeUserId: r.requesterId,
      now,
    });
    return this.add(requestId, donors, now);
  }

  /** Records and alerts the donors who are new to this request. Nobody is alerted twice for one request. */
  private async add(
    requestId: string,
    donors: MatchedDonor[],
    now: Date,
  ): Promise<number> {
    if (donors.length === 0) return 0;
    const added = await this.prisma.$transaction(async (tx) => {
      const [request] = await tx.$queryRaw<
        { status: 'OPEN'; expiresAt: Date }[]
      >`SELECT "status", "expiresAt" FROM "BloodRequest" WHERE "id" = ${requestId} FOR UPDATE`;
      if (!request || !acceptsPledges(request.status, request.expiresAt, now))
        return [];
      const created = await tx.requestMatch.createManyAndReturn({
        data: donors.map((d) => ({
          requestId,
          donorId: d.userId,
          distanceKm: d.distanceKm,
        })),
        skipDuplicates: true,
      });
      if (created.length === 0) return [];
      const r = await tx.bloodRequest.update({
        where: { id: requestId },
        data: { matchedDonors: { increment: created.length } },
        select: {
          bloodGroup: true,
          hospitalName: true,
          city: true,
          urgency: true,
        },
      });
      await tx.notification.createMany({
        data: created.map((m) => ({
          userId: m.donorId,
          type: 'BLOOD_REQUEST',
          payload: {
            requestId,
            ...r,
            bloodGroup: fromDbBloodGroup(r.bloodGroup),
            distanceKm: Math.round(m.distanceKm * 10) / 10,
          },
        })),
      });
      return created.map((m) => m.donorId);
    });
    if (added.length === 0) return 0;
    await this.requests.announce(requestId);
    // Push and email can take a few seconds; nobody should wait for them.
    void this.alerts
      .donorsJoined(requestId, added)
      .then(() => this.requests.announce(requestId));
    return added.length;
  }
}
