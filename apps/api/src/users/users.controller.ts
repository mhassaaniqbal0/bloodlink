import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { PrismaService } from '../prisma/prisma.service.js';
import { toAuthUser, type AuthUser } from '../auth/auth-user.js';
import { UserPolicy } from './user.policy.js';

@Controller('users')
export class UsersController {
  constructor(private readonly prisma: PrismaService) {}

  /** The signed-in user. */
  @Can.Anyone()
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return user;
  }

  /** Every account, newest first (admins only). */
  @Can(UserPolicy, 'list')
  @Get()
  async list() {
    const users = await this.prisma.user.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
    return users.map(toAuthUser);
  }
}
