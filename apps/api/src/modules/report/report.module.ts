import { Module } from '@nestjs/common';

import { FnpClient } from './clients/fnp.client.js';
import { FsspClient } from './clients/fssp.client.js';
import { ReportController } from './report.controller.js';
import { ReportService } from './report.service.js';

@Module({
  controllers: [ReportController],
  providers: [ReportService, FnpClient, FsspClient],
  exports: [ReportService],
})
export class ReportModule {}
