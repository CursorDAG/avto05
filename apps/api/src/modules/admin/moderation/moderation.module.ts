import { Module } from '@nestjs/common';

import { ListingsModule } from '../../listings/listings.module.js';
import { PrismaModule } from '../../prisma/prisma.module.js';

import { ModerationController } from './moderation.controller.js';
import { ModerationService } from './moderation.service.js';

@Module({
  imports: [PrismaModule, ListingsModule],
  controllers: [ModerationController],
  providers: [ModerationService],
  exports: [ModerationService],
})
export class ModerationModule {}
