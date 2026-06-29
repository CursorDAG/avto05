import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import type { Redis } from 'ioredis';

import { REDIS } from '../../common/redis/redis.module.js';

import {
  REVIEW_RATING_RECALC_QUEUE,
  type ReviewRatingRecalcJob,
} from './queue.js';

@Injectable()
export class ReviewQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReviewQueueService.name);
  private ratingQueue?: Queue<ReviewRatingRecalcJob>;

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  onModuleInit(): void {
    this.ratingQueue = new Queue<ReviewRatingRecalcJob>(REVIEW_RATING_RECALC_QUEUE, {
      connection: this.redis,
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: { count: 200 },
        removeOnFail: { age: 7 * 24 * 3600 },
      },
    });
  }

  async emitRatingRecalc(payload: ReviewRatingRecalcJob): Promise<void> {
    if (!this.ratingQueue) return;
    await this.ratingQueue.add('recalc', payload, { jobId: `review-${payload.reviewId}-${payload.reason}` });
    this.logger.log(`emit review.rating-recalc reviewId=${payload.reviewId} reason=${payload.reason}`);
  }

  async onModuleDestroy(): Promise<void> {
    await this.ratingQueue?.close();
  }
}
