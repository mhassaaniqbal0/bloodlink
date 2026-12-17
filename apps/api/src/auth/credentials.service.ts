import { ConflictException, Injectable } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { toAuthUser, type AuthUser } from './auth-user.js';
import type { SignUpInput } from './auth.schemas.js';

@Injectable()
export class CredentialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async register(input: SignUpInput): Promise<AuthUser> {
    const passwordHash = await this.passwordHasher.hash(input.password);
    try {
      const user = await this.prisma.user.create({
        data: {
          name: input.name,
          email: input.email,
          phone: input.phone ?? null,
          role: input.role,
          passwordHash,
        },
      });
      return toAuthUser(user);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('An account with this email already exists');
      }
      throw err;
    }
  }

  /**
   * The user, or `null` for a wrong email or password. An unknown email
   * takes as long as a wrong password, so timing doesn't reveal which
   * emails are registered.
   */
  async verify(email: string, password: string): Promise<AuthUser | null> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    const valid = await this.passwordHasher.verify(password, user?.passwordHash);
    if (!valid || !user) return null;

    if (this.passwordHasher.needsRehash(user.passwordHash)) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await this.passwordHasher.hash(password) },
      });
    }
    return toAuthUser(user);
  }

  async findById(id: string): Promise<AuthUser | null> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    return user ? toAuthUser(user) : null;
  }
}
