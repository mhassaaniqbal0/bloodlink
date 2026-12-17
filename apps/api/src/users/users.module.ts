import { Module } from '@nestjs/common';
import { UserPolicy } from './user.policy.js';
import { UsersController } from './users.controller.js';

@Module({
  controllers: [UsersController],
  providers: [UserPolicy],
})
export class UsersModule {}
