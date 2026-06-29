// [track-K] AntifraudQueueProducer: тонкий фасад над BullMQ-очередями
// `antifraud-phash`, `antifraud-text`, `antifraud-scoring`. JobId — без
// двоеточий (см. AGENT_GUIDE 17a / HANDOVER-track-J), формат `<kind>-<id>`.

import { ANTIFRAUD_QUEUES } from '@avto05/validators';
import type { AntifraudPhashJob, AntifraudScoringJob, AntifraudTextJob } from '@avto05/validators';
import {
  Global,
  Inject,
  Injectable,
  Module,
  type OnModuleDestroy,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import type { Redis } from 'ioredis';

import { REDIS, RedisModule } from '../../common/redis/redis.module.js';

@Injectable()
export class AntifraudQueueProducer implements OnModuleDestroy {
  readonly phashQueue: Queue<AntifraudPhashJob>;
  readonly textQueue: Queue<AntifraudTextJob>;
  readonly scoringQueue: Queue<AntifraudScoringJob>;

  constructor(@Inject(REDIS) redis: Redis) {
    const defaults = {
      attempts: 5,
      backoff: { type: 'exponential' as const, delay: 2000 },
      removeOnComplete: { count: 200 },
      removeOnFail: { age: 7 * 24 * 3600 },
    };
    this.phashQueue = new Queue<AntifraudPhashJob>(ANTIFRAUD_QUEUES.phash, {
      connection: redis,
      defaultJobOptions: defaults,
    });
    this.textQueue = new Queue<AntifraudTextJob>(ANTIFRAUD_QUEUES.text, {
      connection: redis,
      defaultJobOptions: defaults,
    });
    this.scoringQueue = new Queue<AntifraudScoringJob>(ANTIFRAUD_QUEUES.scoring, {
      connection: redis,
      defaultJobOptions: defaults,
    });
  }

  async enqueuePhash(payload: AntifraudPhashJob): Promise<void> {
    await this.phashQueue.add('phash-check', payload, {
      jobId: `phash-${payload.photoId}`,
    });
  }

  async enqueueText(payload: AntifraudTextJob): Promise<void> {
    await this.textQueue.add('text-check', payload, {
      jobId: `text-${payload.listingId}`,
    });
  }

  async enqueueScoring(payload: AntifraudScoringJob): Promise<void> {
    await this.scoringQueue.add('scoring', payload, {
      jobId: `scoring-${payload.listingId}`,
    });
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([
      this.phashQueue.close(),
      this.textQueue.close(),
      this.scoringQueue.close(),
    ]);
  }
}

@Global()
@Module({
  imports: [RedisModule],
  providers: [AntifraudQueueProducer],
  exports: [AntifraudQueueProducer],
})
export class AntifraudQueueModule {}
