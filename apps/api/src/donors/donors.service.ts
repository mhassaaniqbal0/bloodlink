import { Injectable, NotFoundException } from '@nestjs/common';
import type { BloodGroup as DbBloodGroup } from '@prisma/client';
import { checkEligibility, type BloodGroup } from '@bloodlink/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { fromDbBloodGroup, toDbBloodGroup } from './blood-group.js';
import type { DonorProfileInput } from './donor.schemas.js';

interface DonorRow {
  bloodGroup: DbBloodGroup;
  dateOfBirth: Date;
  lastDonationAt: Date | null;
  available: boolean;
  city: string;
  lat: number;
  lng: number;
  notifyRadiusKm: number;
  updatedAt: Date;
  phone: string | null;
}

/** A donor's own profile. Includes their exact location: only ever sent to the donor themself. */
export interface DonorProfileView {
  bloodGroup: BloodGroup;
  dateOfBirth: string;
  lastDonationAt: string | null;
  available: boolean;
  city: string;
  location: { lat: number; lng: number };
  notifyRadiusKm: number;
  /** The account's mobile number, shared with a requester only after a pledge. */
  phone: string | null;
  updatedAt: Date;
  eligibility: { eligible: boolean; reason?: string; eligibleFrom?: string };
}

const day = (d: Date) => d.toISOString().slice(0, 10);

@Injectable()
export class DonorsService {
  constructor(private readonly prisma: PrismaService) {}

  async getMine(userId: string, now = new Date()): Promise<DonorProfileView> {
    const rows = await this.prisma.$queryRaw<DonorRow[]>`
      SELECT d."bloodGroup", d."dateOfBirth", d."lastDonationAt", d."available", d."city", d."notifyRadiusKm",
             d."updatedAt", u."phone",
             ST_Y(d."location"::geometry) AS "lat", ST_X(d."location"::geometry) AS "lng"
      FROM "DonorProfile" d JOIN "User" u ON u."id" = d."userId"
      WHERE d."userId" = ${userId}`;
    if (rows.length === 0)
      throw new NotFoundException('You have not set up your donor profile yet');
    return toView(rows[0], now);
  }

  /** Creates or replaces the donor's profile, and saves their mobile number on the account. */
  async saveMine(
    userId: string,
    input: DonorProfileInput,
  ): Promise<DonorProfileView> {
    const { lat, lng } = input.location;
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { phone: input.phone },
      }),
      this.prisma.$executeRaw`
      INSERT INTO "DonorProfile"
        ("userId", "bloodGroup", "dateOfBirth", "lastDonationAt", "available", "city", "location", "notifyRadiusKm", "updatedAt")
      VALUES (${userId}, ${toDbBloodGroup(input.bloodGroup)}::"BloodGroup", ${input.dateOfBirth}::date, ${input.lastDonationAt},
              ${input.available}, ${input.city}, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
              ${input.notifyRadiusKm}, now())
      ON CONFLICT ("userId") DO UPDATE SET
        "bloodGroup" = EXCLUDED."bloodGroup",
        "dateOfBirth" = EXCLUDED."dateOfBirth",
        "lastDonationAt" = EXCLUDED."lastDonationAt",
        "available" = EXCLUDED."available",
        "city" = EXCLUDED."city",
        "location" = EXCLUDED."location",
        "notifyRadiusKm" = EXCLUDED."notifyRadiusKm",
        "updatedAt" = now()`,
    ]);
    return this.getMine(userId);
  }

  async setAvailability(
    userId: string,
    available: boolean,
  ): Promise<DonorProfileView> {
    const { count } = await this.prisma.donorProfile.updateMany({
      where: { userId },
      data: { available },
    });
    if (count === 0)
      throw new NotFoundException('You have not set up your donor profile yet');
    return this.getMine(userId);
  }
}

export function toView(row: DonorRow, now: Date): DonorProfileView {
  const result = checkEligibility(
    {
      dateOfBirth: row.dateOfBirth,
      lastDonationAt: row.lastDonationAt,
      available: row.available,
    },
    now,
  );
  return {
    bloodGroup: fromDbBloodGroup(row.bloodGroup),
    dateOfBirth: day(row.dateOfBirth),
    lastDonationAt: row.lastDonationAt ? day(row.lastDonationAt) : null,
    available: row.available,
    city: row.city,
    location: { lat: Number(row.lat), lng: Number(row.lng) },
    notifyRadiusKm: row.notifyRadiusKm,
    phone: row.phone,
    updatedAt: row.updatedAt,
    eligibility: result.eligible
      ? { eligible: true }
      : {
          eligible: false,
          reason: result.reason,
          ...(result.eligibleFrom
            ? { eligibleFrom: day(result.eligibleFrom) }
            : {}),
        },
  };
}
