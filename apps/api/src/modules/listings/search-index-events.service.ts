// [track-D-phase4] Эмиттер BullMQ-jobs в очередь `listing.promotion-changed`
// для листинга. Таже самая очередь, что publisher payment-applied (трек J),
// payload расширен опциональным полем `action`. Процессор в apps/worker
// различает upsert и delete ветки (см. docs/CHANGELOG-track-D-phase3.md,
// секция «closure phase-4»).
//
// Почему подключаемся напрямую к Redis, а не через QueueRegistry:
// QueueRegistry ограничен `QueueName` enum (4 очереди), расширять его ради
// одного publisher'а — лишний blast radius для других модулей. BillingEventsService
// сделан по этому же паттерну (см. apps/api/src/modules/billing/billing-events.service.ts).
import type { ListingPromotionChangedPayload } from '@avto05/types';
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import type { Redis } from 'ioredis';

import { REDIS } from '../../common/redis/redis.module.js';
import { BILLING_QUEUES } from '../billing/billing.constants.js';

export type SearchIndexAction = 'upsert' | 'delete';

@Injectable()
export class SearchIndexEventsService implements OnModuleDestroy {
  private readonly logger = new Logger(SearchIndexEventsService.name);
  private readonly queue: Queue<ListingPromotionChangedPayload>;

  constructor(@Inject(REDIS) redis: Redis) {
    this.queue = new Queue<ListingPromotionChangedPayload>(BILLING_QUEUES.listingPromotionChanged, {
      connection: redis,
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: { count: 200 },
        removeOnFail: { age: 7 * 24 * 3600 },
      },
    });
  }

  async emitListingChanged(listingId: string, action: SearchIndexAction): Promise<void> {
    if (!listingId) return;
    // [phase-4] jobId содержит action, чтобы upsert+delete в одном окне не
    // схлопывались BullMQ'шной дедупликацией (Jobs с одинаковым jobId
    // отбрасываются до первого execute). См. HANDOVER phase-2.5 про
    // запрет `:` в jobId.
    const jobId = `crud-${action}-${listingId}-${Date.now()}`;
    try {
      await this.queue.add(
        'crud',
        {
          listingId,
          // [contract-change 2026-10-31] Снимок продвижений не нужен: процессор
          // перечитывает листинг из БД (включая ListingPromotion).
          promotions: [],
          reason: 'CRUD',
          action,
        },
        { jobId },
      );
    } catch (err) {
      // Индексация — best-effort из API. Падение Redis/Bull не должно
      // ломать CRUD. Backfill-скрипт устранит дрифт.
      this.logger.error(
        `failed to enqueue reindex job listingId=${listingId} action=${action}: ${
          (err as Error).message
        }`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close().catch(() => undefined);
  }
}
