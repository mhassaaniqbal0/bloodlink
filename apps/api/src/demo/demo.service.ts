import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { BloodGroup, Prisma } from '@prisma/client';
import { toAuthUser, type AuthUser } from '../auth/auth-user.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RequestsService } from '../requests/requests.service.js';

/** Demos are deleted this long after they start. */
export const DEMO_HOURS = 24;
/** How long a made-up donor "takes" to respond to a visitor's request. */
const RESPONSE_DELAY_MS = 8_000;

const PIMS = { lat: 33.7041, lng: 73.0551 };

/** Made-up donors around Islamabad and Rawalpindi. The O− donors make sure every blood group finds someone. */
const DONORS: { name: string; bloodGroup: BloodGroup; lat: number; lng: number }[] = [
  { name: 'Ayesha', bloodGroup: 'O_NEG', lat: 33.7215, lng: 73.0433 },
  { name: 'Usman', bloodGroup: 'B_POS', lat: 33.6998, lng: 73.0331 },
  { name: 'Zainab', bloodGroup: 'O_POS', lat: 33.6844, lng: 73.0479 },
  { name: 'Hamza', bloodGroup: 'A_POS', lat: 33.6701, lng: 73.0166 },
  { name: 'Sana', bloodGroup: 'B_NEG', lat: 33.6425, lng: 73.0702 },
  { name: 'Ali', bloodGroup: 'O_NEG', lat: 33.6007, lng: 73.0679 },
  { name: 'Maryam', bloodGroup: 'AB_POS', lat: 33.7294, lng: 73.0931 },
  { name: 'Omar', bloodGroup: 'B_POS', lat: 33.5651, lng: 73.0169 },
];

/**
 * A private, temporary BloodLink for each visitor who wants to look around
 * without signing up: their own account, made-up donors and one open request.
 *
 * Everyone in a demo shares a `demoGroup`. Matching only pairs people with the
 * same one, so a demo can't reach real donors or patients, or another demo.
 * Made-up people have no phone number.
 */
@Injectable()
export class DemoService {
  private readonly logger = new Logger(DemoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly requests: RequestsService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  /** Sets up a new demo and returns the visitor's account. */
  async start(): Promise<AuthUser> {
    const demoGroup = randomUUID();
    // Nobody knows this password: a demo is only reached through the session it starts with.
    const passwordHash = await this.passwordHasher.hash(randomUUID());
    const account = (name: string): Prisma.UserCreateManyInput & { id: string } => {
      const id = randomUUID();
      return { id, name, email: `${id}@demo.bloodlink`, passwordHash, role: 'DONOR', demoGroup };
    };
    const visitor = account('Demo visitor');
    const family = account('Bilal');
    const donors = DONORS.map((d) => ({ ...d, user: account(d.name) }));
    const profiles = [
      { userId: visitor.id, bloodGroup: 'O_NEG' as const, lat: 33.7077, lng: 73.0498 },
      ...donors.map((d) => ({ userId: d.user.id, bloodGroup: d.bloodGroup, lat: d.lat, lng: d.lng })),
    ];

    const [, , created] = await this.prisma.$transaction([
      this.prisma.user.createMany({ data: [visitor, family, ...donors.map((d) => d.user)] }),
      this.prisma.$executeRaw`
        INSERT INTO "DonorProfile" ("userId", "bloodGroup", "dateOfBirth", "available", "city", "location", "notifyRadiusKm", "updatedAt")
        SELECT p."userId", p."bloodGroup"::"BloodGroup", '1998-03-14'::date, true, 'Islamabad',
               ST_SetSRID(ST_MakePoint(p."lng", p."lat"), 4326)::geography, 25, now()
        FROM jsonb_to_recordset(${JSON.stringify(profiles)}::jsonb)
          AS p("userId" text, "bloodGroup" text, "lat" float8, "lng" float8)`,
      this.prisma.user.findUniqueOrThrow({ where: { id: visitor.id } }),
    ]);

    const relative = { ...toAuthUser(created), id: family.id, name: family.name, email: family.email };
    const sample = await this.requests.create(relative, {
      patientName: 'Sample patient',
      bloodGroup: 'B+',
      unitsNeeded: 2,
      hospitalName: 'PIMS',
      city: 'Islamabad',
      location: PIMS,
      urgency: 'CRITICAL',
      expiresInHours: DEMO_HOURS,
      note: 'This is a made-up request. Tap “I’m going” to see what a donor sees.',
      contactPhone: null,
    });
    await this.respond(sample.id, visitor.id);

    // The hourly job doesn't run while the server sleeps, so also tidy up here.
    void this.deleteOld();
    return toAuthUser(created);
  }

  /** Has a made-up donor answer a visitor's request a few seconds later, so they can watch it update. */
  respondSoon(requestId: string): void {
    setTimeout(() => void this.respond(requestId), RESPONSE_DELAY_MS).unref();
  }

  /** The nearest made-up donor says "I'm going". Never throws: the request may be cancelled or covered by now. */
  async respond(requestId: string, visitorId?: string): Promise<void> {
    try {
      const match = await this.prisma.requestMatch.findFirst({
        where: {
          requestId,
          donorId: { not: visitorId },
          request: { status: 'OPEN' },
          donor: { user: { demoGroup: { not: null } }, pledges: { none: { requestId } } },
        },
        orderBy: { distanceKm: 'asc' },
        select: { donor: { select: { user: true } } },
      });
      if (match) await this.requests.pledge(toAuthUser(match.donor.user), requestId);
    } catch (err) {
      this.logger.warn(`No demo response to request ${requestId}: ${String(err)}`);
    }
  }

  /** Deletes demos older than `DEMO_HOURS`. Real accounts have no `demoGroup` and are never touched. */
  @Cron(CronExpression.EVERY_HOUR, { name: 'delete-old-demos' })
  async deleteOld(now = new Date()): Promise<number> {
    try {
      const old = { demoGroup: { not: null }, createdAt: { lt: new Date(now.getTime() - DEMO_HOURS * 3600_000) } };
      const ids = (await this.prisma.user.findMany({ where: old, select: { id: true }, take: 1000 })).map((u) => u.id);
      if (ids.length === 0) return 0;
      const [, , { count }] = await this.prisma.$transaction([
        this.prisma.bloodRequest.deleteMany({ where: { requesterId: { in: ids } } }),
        this.prisma.refreshToken.deleteMany({ where: { userId: { in: ids } } }),
        this.prisma.user.deleteMany({ where: { id: { in: ids }, demoGroup: { not: null } } }),
      ]);
      return count;
    } catch (err) {
      this.logger.error(`Could not delete old demos: ${String(err)}`);
      return 0;
    }
  }
}
