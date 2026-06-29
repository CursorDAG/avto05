import {
  startListingExpireRuntime,
  type ListingExpireRuntime,
} from '@avto05/worker/processors/listing-expire';
import {
  createListingImageWorker,
} from '@avto05/worker/processors/listing-image';
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import type { Worker } from 'bullmq';
import type { Redis } from 'ioredis';

import { REDIS } from '../../common/redis/redis.module.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';

// Inline-режим: воркер живёт внутри api-процесса (`WORKER_INLINE=1`). Полезно
// для CI/e2e и dev. В prod флаг должен быть выключен — отдельный воркер-процесс
// (apps/worker) обеспечивает изоляцию ресурсов и независимое масштабирование.
@Injectable()
export class InlineWorkerHost implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(InlineWorkerHost.name);
  private workers: Worker[] = [];
  private expireRuntime?: ListingExpireRuntime;
  private prisma?: PrismaClient;

  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!this.env.WORKER_INLINE) return;

    const workerEnv = {
      NODE_ENV: this.env.NODE_ENV,
      LOG_LEVEL: this.env.LOG_LEVEL,
      WORKER_PORT: 4100,
      WORKER_HOST: '127.0.0.1',
      DATABASE_URL: this.env.DATABASE_URL,
      REDIS_URL: this.env.REDIS_URL,
      S3_ENDPOINT: this.env.S3_ENDPOINT,
      S3_REGION: this.env.S3_REGION,
      S3_ACCESS_KEY: this.env.S3_ACCESS_KEY,
      S3_SECRET_KEY: this.env.S3_SECRET_KEY,
      S3_BUCKET: this.env.S3_BUCKET,
      S3_FORCE_PATH_STYLE: this.env.S3_FORCE_PATH_STYLE,
      S3_PUBLIC_BASE_URL: this.env.S3_PUBLIC_BASE_URL,
      IMAGE_VARIANT_QUALITY_AVIF: 55,
      IMAGE_VARIANT_QUALITY_WEBP: 78,
      IMAGE_VARIANT_QUALITY_JPEG: 82,
      WORKER_CONCURRENCY: 2,
      LISTING_PHOTO_DHASH_DUP_THRESHOLD: this.env.LISTING_PHOTO_DHASH_DUP_THRESHOLD,
      LISTING_EXPIRY_DAYS: this.env.LISTING_EXPIRY_DAYS,
    };

    this.prisma = new PrismaClient();
    await this.prisma.$connect();

    const pinoLogger = (await import('pino')).default({
      level: this.env.LOG_LEVEL,
      base: { component: 'inline-worker' },
    });

    this.workers.push(
      createListingImageWorker({
        redis: this.redis,
        prisma: this.prisma,
        logger: pinoLogger,
        env: workerEnv,
      }),
    );

    this.expireRuntime = await startListingExpireRuntime({
      redis: this.redis,
      prisma: this.prisma,
      logger: pinoLogger,
      env: workerEnv,
    });

    this.logger.log(
      `Inline worker started: ${[
        ...this.workers.map((w) => w.name),
        this.expireRuntime.worker.name,
      ].join(', ')}`,
    );
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all(this.workers.map((w) => w.close()));
    if (this.expireRuntime) await this.expireRuntime.close();
    if (this.prisma) await this.prisma.$disconnect();
  }
}
