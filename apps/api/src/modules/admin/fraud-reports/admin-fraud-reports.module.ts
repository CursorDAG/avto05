// [track-K] Admin Fraud Reports module.

import { Module } from '@nestjs/common';

import { PrismaModule } from '../../prisma/prisma.module.js';

import { AdminFraudReportsController } from './admin-fraud-reports.controller.js';
import { AdminFraudReportsService } from './admin-fraud-reports.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [AdminFraudReportsController],
  providers: [AdminFraudReportsService],
  exports: [AdminFraudReportsService],
})
export class AdminFraudReportsModule {}
