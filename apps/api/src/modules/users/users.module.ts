import { Module } from '@nestjs/common';

import { ConfigModule } from '../../config/config.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { MailerModule } from '../mailer/mailer.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';

import { AvatarService } from './avatar/avatar.service.js';
import { EmailChangeService } from './email-change.service.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [ConfigModule, PrismaModule, AuthModule, MailerModule],
  controllers: [UsersController],
  providers: [UsersService, EmailChangeService, AvatarService],
  exports: [UsersService],
})
export class UsersModule {}
