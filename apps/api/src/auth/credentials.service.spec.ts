import { ConflictException } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Prisma, type User } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service.js';
import { CredentialsService } from './credentials.service.js';

// A cheap hash cost keeps the tests fast; production uses the library's default.
const hasher = new PasswordHasher({ logN: 11 });

function makeService(prisma: Partial<Record<'user', Record<string, unknown>>>) {
  return new CredentialsService(prisma as unknown as PrismaService, hasher);
}

async function storedUser(password: string): Promise<User> {
  return {
    id: 'u1', name: 'Ali', email: 'ali@example.com', phone: null, role: 'DONOR',
    passwordHash: await hasher.hash(password), verifiedAt: null,
    createdAt: new Date(), updatedAt: new Date(), demoGroup: null,
  };
}

describe('CredentialsService', () => {
  it('stores a hash, never the password, and returns the user without it', async () => {
    const create = vi.fn(async ({ data }) => ({ ...(await storedUser('x')), ...data }));
    const user = await makeService({ user: { create } }).register({
      name: 'Ali', email: 'ali@example.com', password: 'correct-horse', role: 'DONOR',
    });

    const saved = create.mock.calls[0][0].data;
    expect(saved.passwordHash).toMatch(/^\$scrypt\$/);
    expect(saved.passwordHash).not.toContain('correct-horse');
    expect(user).not.toHaveProperty('passwordHash');
  });

  it('answers 409 when the email is already registered', async () => {
    const create = vi.fn().mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: 'test' }),
    );
    await expect(
      makeService({ user: { create } }).register({ name: 'Ali', email: 'ali@example.com', password: 'correct-horse', role: 'DONOR' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('returns the user for the right password', async () => {
    const findUnique = vi.fn().mockResolvedValue(await storedUser('correct-horse'));
    const user = await makeService({ user: { findUnique, update: vi.fn() } }).verify('ali@example.com', 'correct-horse');
    expect(user?.id).toBe('u1');
    expect(user).not.toHaveProperty('passwordHash');
  });

  it('returns null for a wrong password', async () => {
    const findUnique = vi.fn().mockResolvedValue(await storedUser('correct-horse'));
    expect(await makeService({ user: { findUnique } }).verify('ali@example.com', 'wrong-password')).toBeNull();
  });

  it('returns null for an unknown email', async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    expect(await makeService({ user: { findUnique } }).verify('nobody@example.com', 'anything')).toBeNull();
  });
});
