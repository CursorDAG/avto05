// [track-K] Anti-fraud module.

import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';

import { PrismaModule } from '../prisma/prisma.module.js';

import { AntifraudEventListener } from './antifraud-event.listener.js';
import { AntifraudQueueModule } from './antifraud-queue.module.js';
import { BlacklistService } from './blacklist.service.js';
import { DeviceFingerprintInterceptor } from './device-fingerprint.interceptor.js';
import { DeviceFingerprintService } from './device-fingerprint.service.js';
import { FraudReportService } from './fraud-report.service.js';

@Module({
  imports: [PrismaModule, AntifraudQueueModule],
  providers: [
    BlacklistService,
    DeviceFingerprintService,
    FraudReportService,
    AntifraudEventListener,
    { provide: APP_INTERCEPTOR, useClass: DeviceFingerprintInterceptor },
  ],
  exports: [
    BlacklistService,
    DeviceFingerprintService,
    FraudReportService,
    AntifraudQueueModule,
  ],
})
export class AntifraudModule {}
