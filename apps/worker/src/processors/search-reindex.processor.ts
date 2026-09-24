// [track-D-phase3] Search reindex processor — реальная интеграция с Meilisearch.
//
// Подписан на BullMQ-очередь `listing.promotion-changed`, которую эмитят:
// 1) payment-applied процессор после применения промо-тарифа (трек J, контракт
//    `{ listingId, promotionType, promotedUntil, reason }`);
// 2) [phase-4] listings.service (API, трек C) на CRUD-события листинга
//    (payload с `reason: 'CRUD'` и `action: 'upsert' | 'delete'`).
//
// Обрабатывает payload:
// 1. Если `action === 'delete'` → вызывает Meili.index('listings').deleteDocument(id).
// 2. Иначе (upsert / legacy без action) — перечитывает Listing из БД,
//    маппит в ListingDocument и вызывает updateDocuments([doc]).
//
// Поведение promotionType=null или promotedUntil в прошлом (upsert-ветка):
// документ остаётся в индексе с promotionRank=0 (см. computePromotionRank).

import type { PrismaClient } from '@avto05/db';
import { Worker, type Job } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import { buildListingDocument } from '../search/listing-document.js';
import { type MeiliClient } from '../search/meili-client.js';

export const QUEUE_PROMOTION_CHANGED = 'listing.promotion-changed';

export interface PromotionChangedPayload {
  listingId: string;
  promotionType: 'BOOST' | 'HIGHLIGHT' | 'TOP' | 'PREMIUM' | null;
  promotedUntil: string | null;
  reason: 'PAID' | 'EXPIRED' | 'REFUNDED' | 'CRUD';
  // [phase-4] default 'upsert' для обратной совместимости с payment-applied.
  action?: 'upsert' | 'delete';
}

interface ProcessorDeps {
  redis: Redis;
  prisma: PrismaClient;
  logger: Logger;
  meili: MeiliClient;
  // [worker-audit] dedicated connection per Worker; см. queue/worker-connection.ts
  createWorkerConnection?: () => Redis;
}

export interface SearchReindexRuntime {
  worker: Worker<PromotionChangedPayload>;
  close: () => Promise<void>;
}

const LISTING_SELECT = {
  id: true,
  shortId: true,
  title: true,
  description: true,
  status: true,
  brandId: true,
  brandName: true,
  modelId: true,
  modelName: true,
  regionId: true,
  cityId: true,
  year: true,
  price: true,
  bodyType: true,
  fuelType: true,
  transmission: true,
  drive: true,
  promotionType: true,
  vehicleAccounting: true,
  promotedUntil: true,
  createdAt: true,
  // [track-W12] Parts API fields + compatibility aggregation.
  kind: true,
  partCategorySlug: true,
  partCondition: true,
  partOriginality: true,
  partBrand: true,
  partNumber: true,
  partCompat: {
    select: {
      brandId: true,
      modelId: true,
    },
  },
} as const;

export type HandleResult =
  | { skipped: 'empty-listing-id' | 'listing-not-found' }
  | { reindexed: string; taskUid: number }
  | { deleted: string; taskUid: number };

export async function handlePromotionChanged(
  prisma: PrismaClient,
  meili: MeiliClient,
  logger: Logger,
  payload: PromotionChangedPayload,
): Promise<HandleResult> {
  if (!payload?.listingId) {
    logger.warn({ payload }, 'promotion-changed: empty listingId, skipping');
    return { skipped: 'empty-listing-id' };
  }

  // [phase-4] delete-ветка: не перечитываем БД — листинг уже soft-deleted/
  // архивирован/маркирован sold. Meili удаляет документ по primaryKey без
  // ошибки, если его не было.
  if (payload.action === 'delete') {
    const enqueued = await meili.listings().deleteDocument(payload.listingId);
    logger.info(
      {
        listingId: payload.listingId,
        meiliTaskUid: enqueued.taskUid,
        payloadReason: payload.reason,
      },
      'promotion-changed: listing deleted from Meilisearch',
    );
    return { deleted: payload.listingId, taskUid: enqueued.taskUid };
  }

  const listing = await prisma.listing.findUnique({
    where: { id: payload.listingId },
    select: LISTING_SELECT,
  });

  if (!listing) {
    logger.warn({ listingId: payload.listingId }, 'promotion-changed: listing not found, skipping');
    return { skipped: 'listing-not-found' };
  }

  const doc = buildListingDocument(listing);
  const enqueued = await meili.listings().updateDocuments([doc]);

  logger.info(
    {
      listingId: listing.id,
      shortId: listing.shortId,
      promotionType: doc.promotionType,
      promotionRank: doc.promotionRank,
      promotedUntil: doc.promotedUntil,
      payloadReason: payload.reason,
      meiliTaskUid: enqueued.taskUid,
    },
    'promotion-changed: listing reindexed in Meilisearch',
  );
  return { reindexed: listing.id, taskUid: enqueued.taskUid };
}

export function createSearchReindexRuntime(deps: ProcessorDeps): SearchReindexRuntime {
  const log = deps.logger.child({ queue: QUEUE_PROMOTION_CHANGED });
  const worker = new Worker<PromotionChangedPayload>(
    QUEUE_PROMOTION_CHANGED,
    async (job: Job<PromotionChangedPayload>) =>
      handlePromotionChanged(deps.prisma, deps.meili, log, job.data),
    {
      connection: deps.createWorkerConnection?.() ?? deps.redis,
      concurrency: 4,
    },
  );

  worker.on('failed', (job, err) => {
    log.error(
      { jobId: job?.id ?? '?', attempt: job?.attemptsMade ?? 0, err: err.message },
      'search-reindex job failed',
    );
  });

  return {
    worker,
    async close() {
      await worker.close();
    },
  };
}
