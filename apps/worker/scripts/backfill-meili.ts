// [track-D-phase4] Backfill Meilisearch из Postgres. Используется:
// - после первичной выкатки Phase 3 (индекс создан, но исторические листинги
//   в нём отсутствуют — promo-триггер их не зацепит);
// - после отвязки Phase 3 от «только promotion-changed» (если API эмит
//   CRUD-events упал, дрейф закрывается запуском этого скрипта).
//
// Идемпотентен: Meili updateDocuments = upsert по primaryKey=id.
//
// Запуск:
//   pnpm --filter @avto05/worker backfill:meili
//
// ENV: DATABASE_URL, MEILI_HOST, MEILI_MASTER_KEY (см. .env.example).

import { PrismaClient } from '@avto05/db';
import pino from 'pino';

import { buildListingDocument } from '../src/search/listing-document.js';
import { createMeiliClient, meiliConfigFromEnv } from '../src/search/meili-client.js';

const BATCH_SIZE = 500;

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
  // [contract-change 2026-10-31] Независимые продвижения: rank и типы
  // считаются из relation, legacy-полей Listing.promotionType больше нет.
  promotions: {
    select: {
      type: true,
      until: true,
    },
  },
  vehicleAccounting: true,
  createdAt: true,
  // [track-W12] Без этих полей бэкфилл терял kind/артикул и ломал поиск
  // запчастей по номеру: документ в Meili оставался без partNumber.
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

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}m${rem}s`;
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  const logger = pino({
    level: 'info',
    transport: {
      target: 'pino-pretty',
      options: { singleLine: true, colorize: false, translateTime: 'SYS:HH:MM:ss' },
    },
  });
  const meili = createMeiliClient(meiliConfigFromEnv());

  await prisma.$connect();

  const total = await prisma.listing.count({
    where: { status: 'PUBLISHED', deletedAt: null },
  });
  logger.info({ total, batchSize: BATCH_SIZE }, 'backfill-meili: start');

  if (total === 0) {
    logger.info('backfill-meili: nothing to index');
    await prisma.$disconnect();
    return;
  }

  const startedAt = Date.now();
  let processed = 0;
  // Курсор по id (cuid/ulid) — стабильная сортировка, устойчивая к insert'ам
  // во время работы. Skip=1 после первой страницы.
  let cursor: string | undefined;

  while (processed < total) {
    const batch = await prisma.listing.findMany({
      where: { status: 'PUBLISHED', deletedAt: null },
      select: LISTING_SELECT,
      orderBy: { id: 'asc' },
      take: BATCH_SIZE,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    if (batch.length === 0) break;

    const docs = batch.map((l) => buildListingDocument(l));
    const { taskUid } = await meili.listings().updateDocuments(docs);

    processed += batch.length;
    cursor = batch[batch.length - 1]!.id;

    const elapsed = Date.now() - startedAt;
    const rate = processed / (elapsed / 1000 || 1);
    const remaining = Math.max(0, total - processed);
    const etaMs = rate > 0 ? (remaining / rate) * 1000 : 0;

    logger.info(
      {
        processed,
        total,
        batch: batch.length,
        meiliTaskUid: taskUid,
        elapsed: formatDuration(elapsed),
        eta: formatDuration(Math.round(etaMs)),
      },
      'backfill-meili: batch indexed',
    );
  }

  const elapsed = Date.now() - startedAt;
  logger.info({ processed, total, elapsed: formatDuration(elapsed) }, 'backfill-meili: done');

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error('[backfill-meili] failed:', err);
  process.exit(1);
});
