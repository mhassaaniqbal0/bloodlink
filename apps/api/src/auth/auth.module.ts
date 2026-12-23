import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { CredentialsService } from './credentials.service.js';
import { JwtAuth } from './jwt.auth.js';
import { PrismaRefreshTokenStore } from './prisma-refresh-token.store.js';
import { TokenRefreshService } from './token-refresh.service.js';

@Module({
  controllers: [AuthController],
  providers: [CredentialsService, JwtAuth, PrismaRefreshTokenStore, TokenRefreshService],
  exports: [CredentialsService],
})
export class AuthModule {}
