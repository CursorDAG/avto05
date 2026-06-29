import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { Worker } from 'bullmq';
import type { Redis } from 'ioredis';

import { REDIS } from '../../common/redis/redis.module.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';

import {
  REVIEW_RATING_RECALC_QUEUE,
  type ReviewRatingRecalcJob,
} from './queue.js';
import { recalcUserRating } from './rating.js';

// Inline-режим обработки очереди review.rating-recalc внутри API-процесса
// (WORKER_INLINE=1, как и для других треков). В prod отключается флагом и
// эту же очередь подхватывает apps/worker (см. processors/review-rating.processor.ts).
@Injectable()
export class ReviewsInlineWorkerHost implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReviewsInlineWorkerHost.name);
  private worker?: Worker<ReviewRatingRecalcJob>;
  private prisma?: PrismaClient;

  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!this.env.WORKER_INLINE) return;

    this.prisma = new PrismaClient();
    await this.prisma.$connect();

    const prisma = this.prisma;
    this.worker = new Worker<ReviewRatingRecalcJob>(
      REVIEW_RATING_RECALC_QUEUE,
      async (job) => {
        const { targetUserId, reviewId, reason } = job.data;
        await prisma.$transaction(async (tx) => {
          await recalcUserRating(tx, targetUserId);
        });
        this.logger.log(
          `rating recalculated user=${targetUserId} reviewId=${reviewId} reason=${reason}`,
        );
      },
      { connection: this.redis, concurrency: 2 },
    );

    this.worker.on('failed', (job, err) => {
      this.logger.error(
        `review.rating-recalc failed job=${job?.id} reviewId=${job?.data?.reviewId} err=${err.message}`,
      );
    });

    this.logger.log(`inline worker started: queue="${REVIEW_RATING_RECALC_QUEUE}"`);
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    await this.prisma?.$disconnect();
  }
}
