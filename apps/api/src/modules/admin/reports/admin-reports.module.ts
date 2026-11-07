import { Module } from '@nestjs/common';

import { ListingsModule } from '../../listings/listings.module.js';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { ModerationModule } from '../moderation/moderation.module.js';

import { AdminReportsController } from './admin-reports.controller.js';
import { AdminReportsService } from './admin-reports.service.js';

@Module({
  imports: [PrismaModule, ModerationModule, ListingsModule],
  controllers: [AdminReportsController],
  providers: [AdminReportsService],
})
export class AdminReportsModule {}
