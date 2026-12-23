import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type RefreshTokenRecord,
  type RefreshTokenStore,
} from '@nestjs/authentication';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';

/** How long to remember a revoked family when none of its tokens is left to say when it expires. */
const FALLBACK_REVOCATION_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * Keeps refresh tokens in Postgres so sign-ins survive restarts and work
 * across several API instances. Only SHA-256 hashes of tokens are stored.
 */
@Injectable()
export class PrismaRefreshTokenStore implements RefreshTokenStore {
  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ refreshTokens: this });
  }

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const row = await this.prisma.refreshToken.findUnique({ where: { id } });
    if (!row) return undefined;
    return {
      id: row.id,
      familyId: row.familyId,
      userId: row.userId,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      familyExpiresAt: row.familyExpiresAt,
      ...(row.usedAt ? { usedAt: row.usedAt } : {}),
      ...(row.claims ? { claims: row.claims as Record<string, unknown> } : {}),
    };
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    const now = record.createdAt;
    await this.prisma.$transaction([
      // Keep the tables bounded: drop families past their absolute expiry.
      this.prisma.refreshToken.deleteMany({ where: { familyExpiresAt: { lt: now } } }),
      this.prisma.revokedTokenFamily.deleteMany({ where: { expiresAt: { lt: now } } }),
      this.prisma.refreshToken.create({
        data: {
          id: record.id,
          familyId: record.familyId,
          userId: record.userId,
          createdAt: record.createdAt,
          expiresAt: record.expiresAt,
          familyExpiresAt: record.familyExpiresAt,
          usedAt: record.usedAt ?? null,
          claims: (record.claims as Prisma.InputJsonValue | undefined) ?? Prisma.DbNull,
        },
      }),
    ]);
  }

  /** One conditional UPDATE, so of two concurrent refreshes with the same token exactly one wins. */
  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { id, usedAt: null },
      data: { usedAt: at },
    });
    return count === 1;
  }

  /**
   * Makes a spent token usable again if the token that replaced it was never
   * used, and cancels that replacement. A cancelled token is marked used and
   * already expired: presenting it counts as reuse, and it can't be restored.
   */
  async restoreIfReplacementUnused(id: string, now = new Date()): Promise<void> {
    const spent = await this.prisma.refreshToken.findUnique({ where: { id } });
    if (!spent?.usedAt || spent.expiresAt <= now) return;
    const newer = await this.prisma.refreshToken.findMany({
      where: {
        familyId: spent.familyId,
        createdAt: { gt: spent.createdAt },
        expiresAt: { gt: now },
      },
      select: { id: true, usedAt: true },
      take: 2,
    });
    if (newer.length !== 1 || newer[0].usedAt) return;
    await this.prisma.$transaction(async (tx) => {
      // Checked again in the update: the replacement may have been used in the meantime.
      const { count } = await tx.refreshToken.updateMany({
        where: { id: newer[0].id, usedAt: null },
        data: { usedAt: now, expiresAt: now },
      });
      if (count === 1)
        await tx.refreshToken.update({ where: { id }, data: { usedAt: null } });
    });
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    const token = await this.prisma.refreshToken.findFirst({
      where: { familyId },
      select: { familyExpiresAt: true },
    });
    const expiresAt = token?.familyExpiresAt ?? new Date(Date.now() + FALLBACK_REVOCATION_MS);
    await this.prisma.revokedTokenFamily.createMany({
      data: [{ familyId, expiresAt }],
      skipDuplicates: true,
    });
  }

  async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    const row = await this.prisma.revokedTokenFamily.findUnique({ where: { familyId } });
    return row !== null;
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    const families = await this.prisma.refreshToken.findMany({
      where: { userId },
      distinct: ['familyId'],
      select: { familyId: true, familyExpiresAt: true },
    });
    if (families.length === 0) return;
    await this.prisma.revokedTokenFamily.createMany({
      data: families.map((f) => ({ familyId: f.familyId, expiresAt: f.familyExpiresAt })),
      skipDuplicates: true,
    });
  }
}
