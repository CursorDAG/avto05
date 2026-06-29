// [track-H] Inline-host: запускает notification worker'ы внутри api-процесса
// под WORKER_INLINE=1 (dev/CI). В prod — отдельный apps/worker.

import {
  notificationsConfigFromEnv,
  startNotificationsRuntime,
  type NotificationsRuntime,
} from '@avto05/worker/processors/notifications';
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

@Injectable()
export class NotificationsInlineHost implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsInlineHost.name);
  private runtime?: NotificationsRuntime;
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
      base: { component: 'inline-notifications' },
    });

    this.runtime = startNotificationsRuntime({
      redis: this.redis,
      prisma: this.prisma,
      logger: pinoLogger,
      ...notificationsConfigFromEnv(process.env),
    });

    this.logger.log(
      `Inline notifications workers started: ${this.runtime.workers.map((w) => w.name).join(', ')}`,
    );
  }

  async onModuleDestroy(): Promise<void> {
    if (this.runtime) await this.runtime.close();
    if (this.prisma) await this.prisma.$disconnect();
  }
}
