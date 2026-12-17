import type { AuthenticationStorage } from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { PrismaRefreshTokenStore } from '../src/auth/prisma-refresh-token.store.js';

// The library's own checks for a refresh-token store, run against Postgres,
// including concurrent refreshes of one token (only one may win).
const prisma = new PrismaService();
const storage = { registerSource: () => undefined } as unknown as AuthenticationStorage;

describe('PrismaRefreshTokenStore (contract)', () => {
  afterAll(async () => {
    // The contract uses made-up user ids that match no account: remove what it wrote.
    await prisma.$executeRaw`DELETE FROM "RefreshToken" WHERE "userId" NOT IN (SELECT id FROM "User")`;
    await prisma.$executeRaw`DELETE FROM "RevokedTokenFamily" WHERE "familyId" NOT IN (SELECT "familyId" FROM "RefreshToken")`;
    await prisma.$disconnect();
  });

  const cases = authenticationStoreContract(
    () => ({ refreshTokens: new PrismaRefreshTokenStore(prisma, storage) }),
    { contracts: ['refreshTokens'], concurrent: true },
  );

  for (const c of cases) {
    it(c.name, () => c.run());
  }
});
