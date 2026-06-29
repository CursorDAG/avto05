import { createPaymentAppliedRuntime, type PaymentAppliedRuntime } from '@avto05/worker/processors/billing/payment-applied';
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';

import { REDIS } from '../../common/redis/redis.module.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';

// Inline-режим биллинга. Запускается только под WORKER_INLINE=1.
@Injectable()
export class InlineBillingWorkerHost implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(InlineBillingWorkerHost.name);
  private runtime?: PaymentAppliedRuntime;
  private prisma?: PrismaClient;

  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!this.env.WORKER_INLINE) return;

    this.prisma = new PrismaClient();
    await this.prisma.$connect();

    const pinoLogger = (await import('pino')).default({
      level: this.env.LOG_LEVEL,
      base: { component: 'inline-billing-worker' },
    });

    this.runtime = createPaymentAppliedRuntime({
      redis: this.redis,
      prisma: this.prisma,
      logger: pinoLogger,
    });
    this.logger.log(`Inline billing worker started: ${this.runtime.worker.name}`);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.runtime) await this.runtime.close();
    if (this.prisma) await this.prisma.$disconnect();
  }
}
