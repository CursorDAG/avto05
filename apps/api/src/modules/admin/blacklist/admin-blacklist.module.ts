// [track-K] Admin Blacklist module.

import { Module } from '@nestjs/common';

import { AntifraudModule } from '../../antifraud/antifraud.module.js';
import { PrismaModule } from '../../prisma/prisma.module.js';

import { AdminBlacklistController } from './admin-blacklist.controller.js';
import { AdminBlacklistService } from './admin-blacklist.service.js';

@Module({
  imports: [PrismaModule, AntifraudModule],
  controllers: [AdminBlacklistController],
  providers: [AdminBlacklistService],
  exports: [AdminBlacklistService],
})
export class AdminBlacklistModule {}
