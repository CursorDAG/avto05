import { Module } from '@nestjs/common';

import { RequireVerifiedPhoneGuard } from '../../common/auth/require-verified-phone.guard.js';
import { ConfigModule } from '../../config/config.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { MailerModule } from '../mailer/mailer.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';

import { GreenApiService } from './green-api.service.js';
import { MyPhonesController } from './me-phones.controller.js';
import { VerificationController } from './verification.controller.js';
import { VerificationService } from './verification.service.js';

@Module({
  imports: [ConfigModule, PrismaModule, AuthModule, MailerModule],
  controllers: [VerificationController, MyPhonesController],
  providers: [VerificationService, GreenApiService, RequireVerifiedPhoneGuard],
  exports: [VerificationService, RequireVerifiedPhoneGuard],
})
export class VerificationModule {}
