import { Module } from '@nestjs/common';

import { RequireVerifiedEmailGuard } from '../../common/auth/require-verified-email.guard.js';
import { AuthModule } from '../auth/auth.module.js';
import { ChatModule } from '../chat/chat.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { VerificationModule } from '../verification/verification.module.js';

import { ConversationsController } from './conversations.controller.js';
import { ConversationsService } from './conversations.service.js';
import { PiiDetectorService } from './pii-detector.service.js';

@Module({
  imports: [PrismaModule, AuthModule, VerificationModule, ChatModule],
  controllers: [ConversationsController],
  providers: [ConversationsService, PiiDetectorService, RequireVerifiedEmailGuard],
  exports: [ConversationsService, PiiDetectorService],
})
export class ConversationsModule {}
