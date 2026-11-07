import { Module } from '@nestjs/common';

import { ListingsModule } from '../listings/listings.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';

import { ReportAutoHideService } from './report-auto-hide.service.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({
  // ListingsModule даёт SearchIndexEventsService (снять объявление из Meili
  // при автоскрытии). AdminConfigService глобальный (AdminConfigModule).
  imports: [PrismaModule, ListingsModule],
  controllers: [ReportsController],
  providers: [ReportsService, ReportAutoHideService],
})
export class ReportsModule {}
