import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { BloodGroup as DbBloodGroup, Prisma, RequestStatus, Urgency } from '@prisma/client';
import type { BloodGroup } from '@bloodlink/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { fromDbBloodGroup, toDbBloodGroup } from '../donors/blood-group.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DonorMatchingService } from './donor-matching.service.js';
import { acceptsPledges, effectiveStatus } from './request-status.js';
import type { CreateRequestInput } from './request.schemas.js';

/** A requester may post this many requests in any 24 hours. */
export const MAX_REQUESTS_PER_DAY = 5;

interface RequestRow {
  id: string;
  requesterId: string;
  patientName: string;
  bloodGroup: DbBloodGroup;
  unitsNeeded: number;
  hospitalName: string;
  city: string;
  lat: number;
  lng: number;
  urgency: Urgency;
  status: RequestStatus;
  note: string | null;
  matchedDonors: number;
  searchRadiusKm: number | null;
  expiresAt: Date;
  createdAt: Date;
  pledged: number;
}

export interface RequestView {
  id: string;
  patientName: string;
  bloodGroup: BloodGroup;
  unitsNeeded: number;
  unitsPledged: number;
  hospitalName: string;
  city: string;
  /** The hospital's location (public), not anyone's home. */
  location: { lat: number; lng: number };
  urgency: Urgency;
  status: RequestStatus;
  note: string | null;
  expiresAt: Date;
  createdAt: Date;
}

/** What the requester sees: who was alerted and who is coming, by distance only. */
export interface OwnRequestView extends RequestView {
  matchedDonors: number;
  searchRadiusKm: number | null;
  pledges: { distanceKm: number; pledgedAt: Date }[];
}

/** What an alerted donor sees. */
export interface DonorRequestView extends RequestView {
  distanceKm: number;
  myPledge: 'GOING' | 'CANCELLED' | null;
}

const URGENCY_ORDER: Record<Urgency, number> = { CRITICAL: 0, URGENT: 1, NORMAL: 2 };

export function toRequestView(row: RequestRow, now: Date): RequestView {
  return {
    id: row.id,
    patientName: row.patientName,
    bloodGroup: fromDbBloodGroup(row.bloodGroup),
    unitsNeeded: row.unitsNeeded,
    unitsPledged: Number(row.pledged),
    hospitalName: row.hospitalName,
    city: row.city,
    location: { lat: Number(row.lat), lng: Number(row.lng) },
    urgency: row.urgency,
    status: effectiveStatus(row.status, row.expiresAt, now),
    note: row.note,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
  };
}

@Injectable()
export class RequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly matching: DonorMatchingService,
  ) {}

  /**
   * Posts a request, finds donors to alert (widening 5 → 10 → 25 km), and
   * records a match and a notification for each of them.
   */
  async create(user: AuthUser, input: CreateRequestInput, now = new Date()): Promise<OwnRequestView> {
    const since = new Date(now.getTime() - 24 * 3600_000);
    const recent = await this.prisma.bloodRequest.count({ where: { requesterId: user.id, createdAt: { gte: since } } });
    if (recent >= MAX_REQUESTS_PER_DAY) {
      throw new HttpException(
        `You can post up to ${MAX_REQUESTS_PER_DAY} requests a day. Please try again later.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const { radiusKm, donors } = await this.matching.findMatches({
      bloodGroup: input.bloodGroup,
      unitsNeeded: input.unitsNeeded,
      location: input.location,
      excludeUserId: user.id,
      now,
    });

    const expiresAt = new Date(now.getTime() + input.expiresInHours * 3600_000);
    const id = await this.prisma.$transaction(async (tx) => {
      const [created] = await tx.$queryRaw<{ id: string }[]>`
        INSERT INTO "BloodRequest" ("id", "requesterId", "patientName", "bloodGroup", "unitsNeeded", "hospitalName",
          "city", "location", "urgency", "note", "matchedDonors", "searchRadiusKm", "expiresAt", "createdAt", "updatedAt")
        VALUES (gen_random_uuid()::text, ${user.id}, ${input.patientName}, ${toDbBloodGroup(input.bloodGroup)}::"BloodGroup",
          ${input.unitsNeeded}, ${input.hospitalName}, ${input.city},
          ST_SetSRID(ST_MakePoint(${input.location.lng}, ${input.location.lat}), 4326)::geography,
          ${input.urgency}::"Urgency", ${input.note ?? null}, ${donors.length}, ${radiusKm}, ${expiresAt}, ${now}, ${now})
        RETURNING "id"`;
      if (donors.length > 0) {
        await tx.requestMatch.createMany({
          data: donors.map((d) => ({ requestId: created.id, donorId: d.userId, distanceKm: d.distanceKm })),
        });
        await tx.notification.createMany({
          data: donors.map((d) => ({
            userId: d.userId,
            type: 'BLOOD_REQUEST',
            payload: {
              requestId: created.id,
              bloodGroup: input.bloodGroup,
              hospitalName: input.hospitalName,
              city: input.city,
              urgency: input.urgency,
              distanceKm: Math.round(d.distanceKm * 10) / 10,
            } satisfies Prisma.InputJsonObject,
          })),
        });
      }
      return created.id;
    });

    return this.getOwn(user, id, now);
  }

  /** The requester's own requests, newest first. */
  async listOwn(user: AuthUser, now = new Date()): Promise<RequestView[]> {
    const rows = await this.rows(this.prisma, { requesterId: user.id });
    return rows.map((r) => toRequestView(r, now));
  }

  /** One request, shaped for whoever is asking: its requester or an alerted donor. */
  async getForUser(user: AuthUser, id: string, now = new Date()): Promise<OwnRequestView | DonorRequestView> {
    const [row] = await this.rows(this.prisma, { id });
    if (!row) throw new NotFoundException('Request not found');
    if (row.requesterId === user.id || user.role === 'ADMIN') return this.getOwn(user, id, now);

    const match = await this.prisma.requestMatch.findUnique({
      where: { requestId_donorId: { requestId: id, donorId: user.id } },
      include: { donor: { select: { pledges: { where: { requestId: id }, select: { status: true } } } } },
    });
    // Not the requester and not alerted: as far as this user knows, it doesn't exist.
    if (!match) throw new NotFoundException('Request not found');
    return this.donorView(row, match.distanceKm, match.donor.pledges[0]?.status, now);
  }

  /** Requests the signed-in donor was alerted for that still need or have donors, most urgent first. */
  async listForDonor(user: AuthUser, now = new Date()): Promise<DonorRequestView[]> {
    const matches = await this.prisma.requestMatch.findMany({
      where: { donorId: user.id, request: { expiresAt: { gt: now }, status: { in: ['OPEN', 'COVERED'] } } },
      select: { requestId: true, distanceKm: true },
    });
    if (matches.length === 0) return [];
    const ids = matches.map((m) => m.requestId);
    const [rows, pledges] = await Promise.all([
      this.rows(this.prisma, { id: { in: ids } }),
      this.prisma.pledge.findMany({ where: { donorId: user.id, requestId: { in: ids } }, select: { requestId: true, status: true } }),
    ]);
    const distance = new Map(matches.map((m) => [m.requestId, m.distanceKm]));
    const mine = new Map(pledges.map((p) => [p.requestId, p.status]));
    return rows
      .map((r) => this.donorView(r, distance.get(r.id) ?? 0, mine.get(r.id), now))
      .sort(
        (a, b) =>
          Number(a.status !== 'OPEN') - Number(b.status !== 'OPEN') ||
          URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency] ||
          a.distanceKm - b.distanceKm,
      );
  }

  /**
   * "I'm going". Only donors alerted for the request can pledge, and only
   * while it is open. The request row is locked so two donors pledging for
   * the last unit can't both get in; the pledge that fills it marks it COVERED.
   */
  async pledge(user: AuthUser, id: string, now = new Date()): Promise<DonorRequestView> {
    await this.prisma.$transaction(async (tx) => {
      const request = await this.lock(tx, id);
      const match = await tx.requestMatch.findUnique({ where: { requestId_donorId: { requestId: id, donorId: user.id } } });
      if (!request || !match) throw new NotFoundException('Request not found');

      const existing = await tx.pledge.findUnique({ where: { requestId_donorId: { requestId: id, donorId: user.id } } });
      if (existing?.status === 'GOING') return;
      if (!acceptsPledges(request.status, request.expiresAt, now)) {
        throw new ConflictException(
          effectiveStatus(request.status, request.expiresAt, now) === 'COVERED'
            ? 'Enough donors are already on their way. Thank you!'
            : 'This request is no longer open.',
        );
      }

      await tx.pledge.upsert({
        where: { requestId_donorId: { requestId: id, donorId: user.id } },
        create: { requestId: id, donorId: user.id },
        update: { status: 'GOING' },
      });
      const going = await tx.pledge.count({ where: { requestId: id, status: 'GOING' } });
      if (going >= request.unitsNeeded) {
        await tx.bloodRequest.update({ where: { id }, data: { status: 'COVERED' } });
      }
    });
    return this.getForUser(user, id, now) as Promise<DonorRequestView>;
  }

  /** "I can't make it". Reopens a covered request if it now needs donors again. */
  async withdraw(user: AuthUser, id: string, now = new Date()): Promise<DonorRequestView> {
    await this.prisma.$transaction(async (tx) => {
      const request = await this.lock(tx, id);
      const pledge = await tx.pledge.findUnique({ where: { requestId_donorId: { requestId: id, donorId: user.id } } });
      if (!request || !pledge) throw new NotFoundException('You have not pledged to this request');
      if (pledge.status !== 'GOING') return;

      await tx.pledge.update({ where: { id: pledge.id }, data: { status: 'CANCELLED' } });
      const going = await tx.pledge.count({ where: { requestId: id, status: 'GOING' } });
      if (request.status === 'COVERED' && going < request.unitsNeeded && request.expiresAt > now) {
        await tx.bloodRequest.update({ where: { id }, data: { status: 'OPEN' } });
      }
    });
    return this.getForUser(user, id, now) as Promise<DonorRequestView>;
  }

  /** The requester closes their request. Donors stop seeing it. */
  async cancel(user: AuthUser, id: string, now = new Date()): Promise<OwnRequestView> {
    const request = await this.prisma.bloodRequest.findUnique({ where: { id }, select: { requesterId: true, status: true } });
    if (!request) throw new NotFoundException('Request not found');
    if (request.requesterId !== user.id && user.role !== 'ADMIN') throw new ForbiddenException();
    if (request.status === 'OPEN' || request.status === 'COVERED') {
      await this.prisma.bloodRequest.update({ where: { id }, data: { status: 'CANCELLED' } });
    }
    return this.getOwn(user, id, now);
  }

  private async getOwn(user: AuthUser, id: string, now: Date): Promise<OwnRequestView> {
    const [row] = await this.rows(this.prisma, { id });
    if (!row) throw new NotFoundException('Request not found');
    if (row.requesterId !== user.id && user.role !== 'ADMIN') throw new ForbiddenException();
    const pledges = await this.prisma.pledge.findMany({
      where: { requestId: id, status: 'GOING' },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true, donor: { select: { matches: { where: { requestId: id }, select: { distanceKm: true } } } } },
    });
    return {
      ...toRequestView(row, now),
      matchedDonors: row.matchedDonors,
      searchRadiusKm: row.searchRadiusKm,
      pledges: pledges.map((p) => ({
        distanceKm: Math.round((p.donor.matches[0]?.distanceKm ?? 0) * 10) / 10,
        pledgedAt: p.createdAt,
      })),
    };
  }

  private donorView(row: RequestRow, distanceKm: number, pledge: string | undefined, now: Date): DonorRequestView {
    return {
      ...toRequestView(row, now),
      distanceKm: Math.round(distanceKm * 10) / 10,
      myPledge: pledge === 'GOING' || pledge === 'CANCELLED' ? pledge : null,
    };
  }

  private async lock(tx: Prisma.TransactionClient, id: string) {
    const [row] = await tx.$queryRaw<{ status: RequestStatus; expiresAt: Date; unitsNeeded: number }[]>`
      SELECT "status", "expiresAt", "unitsNeeded" FROM "BloodRequest" WHERE "id" = ${id} FOR UPDATE`;
    return row;
  }

  /** Requests with their location and GOING pledge count. */
  private async rows(
    db: PrismaService | Prisma.TransactionClient,
    where: { id?: string | { in: string[] }; requesterId?: string },
  ): Promise<RequestRow[]> {
    const ids = typeof where.id === 'string' ? [where.id] : where.id?.in;
    return db.$queryRaw<RequestRow[]>`
      SELECT r."id", r."requesterId", r."patientName", r."bloodGroup", r."unitsNeeded", r."hospitalName", r."city",
             ST_Y(r."location"::geometry) AS "lat", ST_X(r."location"::geometry) AS "lng",
             r."urgency", r."status", r."note", r."matchedDonors", r."searchRadiusKm", r."expiresAt", r."createdAt",
             (SELECT count(*)::int FROM "Pledge" p WHERE p."requestId" = r."id" AND p."status" = 'GOING') AS "pledged"
      FROM "BloodRequest" r
      WHERE (${ids ?? null}::text[] IS NULL OR r."id" = ANY(${ids ?? null}::text[]))
        AND (${where.requesterId ?? null}::text IS NULL OR r."requesterId" = ${where.requesterId ?? null})
      ORDER BY r."createdAt" DESC
      LIMIT 100`;
  }
}
