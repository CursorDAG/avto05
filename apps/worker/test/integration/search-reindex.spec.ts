// [track-D-phase3] Integration test: end-to-end reindex через реальный Meili + Redis + Postgres.
//
// Требует поднятый docker compose (postgres:5433, redis:6379, meili:7700)
// и применённые миграции + seed (catalog + хотя бы один user). Если данных
// нет — тест явно падает с сообщением, что нужен seed.
//
// Что проверяет:
// 1. setup-meili-index создаёт индекс `listings` с нужными settings (гейт
//    выполняется здесь через createMeiliClient + updateSettings, чтобы тест
//    был самодостаточен, но дублирование с scripts/setup-meili-index — ok).
// 2. createSearchReindexRuntime запускает BullMQ-worker.
// 3. Листинг → Queue.add → processor отработал → getDocument возвращает
//    ожидаемые поля и правильный promotionRank.

import { randomUUID } from 'node:crypto';

import { PrismaClient } from '@avto05/db';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import pino from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  QUEUE_PROMOTION_CHANGED,
  createSearchReindexRuntime,
  type SearchReindexRuntime,
} from '../../src/processors/search-reindex.processor.js';
import { createWorkerConnectionRegistry } from '../../src/queue/worker-connection.js';
import {
  LISTING_INDEX_PRIMARY_KEY,
  LISTING_INDEX_SETTINGS,
} from '../../src/search/listing-index.js';
import {
  createMeiliClient,
  meiliConfigFromEnv,
  LISTINGS_INDEX,
  type MeiliClient,
} from '../../src/search/meili-client.js';

const TASK_TIMEOUT = 30_000;

async function waitUntil(
  predicate: () => Promise<boolean>,
  timeoutMs: number,
  intervalMs = 200,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`waitUntil timed out after ${timeoutMs}ms`);
}

async function ensureIndex(meili: MeiliClient): Promise<void> {
  const existing = await meili.raw.getIndexes({ limit: 1000 });
  if (!existing.results.some((i) => i.uid === LISTINGS_INDEX)) {
    const created = await meili.raw.createIndex(LISTINGS_INDEX, {
      primaryKey: LISTING_INDEX_PRIMARY_KEY,
    });
    await meili.raw.waitForTask(created.taskUid, { timeOutMs: TASK_TIMEOUT });
  }
  const settings = await meili.listings().updateSettings({
    searchableAttributes: [...LISTING_INDEX_SETTINGS.searchableAttributes],
    filterableAttributes: [...LISTING_INDEX_SETTINGS.filterableAttributes],
    sortableAttributes: [...LISTING_INDEX_SETTINGS.sortableAttributes],
    rankingRules: [...LISTING_INDEX_SETTINGS.rankingRules],
  });
  await meili.raw.waitForTask(settings.taskUid, { timeOutMs: TASK_TIMEOUT });
}

describe('search-reindex (integration)', () => {
  const prisma = new PrismaClient();
  const redis = new Redis(process.env.REDIS_URL!, { maxRetriesPerRequest: null });
  const workerConnections = createWorkerConnectionRegistry(process.env.REDIS_URL!);
  const logger = pino({ level: 'silent' });
  const meili = createMeiliClient(meiliConfigFromEnv());
  let runtime: SearchReindexRuntime | null = null;
  let queue: Queue | null = null;

  const createdListingIds: string[] = [];

  beforeAll(async () => {
    await prisma.$connect();
    await ensureIndex(meili);
    runtime = createSearchReindexRuntime({
      redis,
      prisma,
      logger,
      meili,
      createWorkerConnection: () => workerConnections.create(),
    });
    queue = new Queue(QUEUE_PROMOTION_CHANGED, { connection: redis });
  }, TASK_TIMEOUT);

  afterAll(async () => {
    if (createdListingIds.length > 0) {
      await prisma.listing.deleteMany({ where: { id: { in: createdListingIds } } });
      await meili
        .listings()
        .deleteDocuments(createdListingIds)
        .catch(() => null);
    }
    if (runtime) await runtime.close();
    if (queue) await queue.close();
    await workerConnections.closeAll();
    await prisma.$disconnect();
    await redis.quit();
  });

  it('publishes listing → queue → Meili document: TOP+URGENT одновременно, promotionRank=5', async () => {
    const brand = await prisma.brand.findFirst();
    const model = brand ? await prisma.model.findFirst({ where: { brandId: brand.id } }) : null;
    const city = await prisma.city.findFirst({ include: { region: true } });
    const category = await prisma.category.findFirst();
    const author = await prisma.user.findFirst();
    if (!brand || !model || !city || !category || !author) {
      throw new Error(
        'Integration test requires seeded catalog + user. Run: pnpm --filter @avto05/db seed:dev',
      );
    }

    const shortId = `T${randomUUID().slice(0, 6).toUpperCase()}`;
    const topUntil = new Date(Date.now() + 7 * 24 * 3600 * 1000);
    const urgentUntil = new Date(Date.now() + 3 * 24 * 3600 * 1000);
    const listing = await prisma.listing.create({
      data: {
        shortId,
        authorId: author.id,
        categoryId: category.id,
        brandId: brand.id,
        brandName: brand.name,
        modelId: model.id,
        modelName: model.name,
        title: `Integration BMW ${shortId}`,
        description: 'Test description for reindex',
        price: 1_234_567,
        year: 2020,
        mileage: 50000,
        bodyType: 'SEDAN',
        fuelType: 'PETROL',
        transmission: 'AUTOMATIC',
        drive: 'RWD',
        color: 'black',
        condition: 'USED',
        regionId: city.regionId,
        regionName: city.region.name,
        cityId: city.id,
        cityName: city.name,
        attributes: {},
        status: 'PUBLISHED',
        publishedAt: new Date(),
        // [contract-change 2026-10-31] Продвижения — отдельные строки
        // ListingPromotion; TOP и URGENT могут действовать одновременно.
        promotions: {
          create: [
            { type: 'TOP', until: topUntil },
            { type: 'URGENT', until: urgentUntil },
          ],
        },
      },
      select: { id: true },
    });
    createdListingIds.push(listing.id);

    await queue!.add(
      'changed',
      {
        listingId: listing.id,
        promotions: [
          { type: 'TOP', until: topUntil.toISOString() },
          { type: 'URGENT', until: urgentUntil.toISOString() },
        ],
        reason: 'PAID',
      },
      { jobId: `promo-${listing.id}-TOP-${topUntil.getTime()}` },
    );

    await waitUntil(async () => {
      try {
        await meili.listings().getDocument(listing.id);
        return true;
      } catch {
        return false;
      }
    }, TASK_TIMEOUT);

    const doc = await meili.listings().getDocument<Record<string, unknown>>(listing.id);
    expect(doc.id).toBe(listing.id);
    expect(doc.promotionTypes).toEqual(['URGENT', 'TOP']);
    expect(doc.promotionRank).toBe(5);
    expect(doc.brandId).toBe(brand.id);
    expect(doc.modelId).toBe(model.id);
    expect(doc.status).toBe('PUBLISHED');
    expect(doc.priceAmount).toBeCloseTo(1_234_567, 0);
  });

  it('promo истёк → promotionRank=0 (документ остаётся в индексе)', async () => {
    const brand = await prisma.brand.findFirst();
    const model = brand ? await prisma.model.findFirst({ where: { brandId: brand.id } }) : null;
    const city = await prisma.city.findFirst({ include: { region: true } });
    const category = await prisma.category.findFirst();
    const author = await prisma.user.findFirst();
    if (!brand || !model || !city || !category || !author) return;

    const shortId = `E${randomUUID().slice(0, 6).toUpperCase()}`;
    const expiredUntil = new Date(Date.now() - 24 * 3600 * 1000);
    const listing = await prisma.listing.create({
      data: {
        shortId,
        authorId: author.id,
        categoryId: category.id,
        brandId: brand.id,
        brandName: brand.name,
        modelId: model.id,
        modelName: model.name,
        title: `Expired ${shortId}`,
        description: 'Expired promo',
        price: 500000,
        year: 2015,
        mileage: 120000,
        bodyType: 'HATCHBACK',
        fuelType: 'DIESEL',
        transmission: 'MANUAL',
        drive: 'FWD',
        color: 'white',
        condition: 'USED',
        regionId: city.regionId,
        regionName: city.region.name,
        cityId: city.id,
        cityName: city.name,
        attributes: {},
        status: 'PUBLISHED',
        publishedAt: new Date(),
        promotions: { create: [{ type: 'BOOST', until: expiredUntil }] },
      },
      select: { id: true },
    });
    createdListingIds.push(listing.id);

    await queue!.add(
      'changed',
      {
        listingId: listing.id,
        promotions: [{ type: 'BOOST', until: expiredUntil.toISOString() }],
        reason: 'EXPIRED',
      },
      { jobId: `promo-${listing.id}-BOOST-${expiredUntil.getTime()}` },
    );

    await waitUntil(async () => {
      try {
        await meili.listings().getDocument(listing.id);
        return true;
      } catch {
        return false;
      }
    }, TASK_TIMEOUT);

    const doc = await meili.listings().getDocument<Record<string, unknown>>(listing.id);
    expect(doc.promotionRank).toBe(0);
    expect(doc.promotionTypes).toEqual([]);
  });

  // [track-D-phase4] CRUD-ветка очереди: upsert при публикации, delete при soft-delete.
  it('action=upsert → документ появился; action=delete → документ исчез', async () => {
    const brand = await prisma.brand.findFirst();
    const model = brand ? await prisma.model.findFirst({ where: { brandId: brand.id } }) : null;
    const city = await prisma.city.findFirst({ include: { region: true } });
    const category = await prisma.category.findFirst();
    const author = await prisma.user.findFirst();
    if (!brand || !model || !city || !category || !author) {
      throw new Error('Integration test requires seeded catalog + user.');
    }

    const shortId = `C${randomUUID().slice(0, 6).toUpperCase()}`;
    const listing = await prisma.listing.create({
      data: {
        shortId,
        authorId: author.id,
        categoryId: category.id,
        brandId: brand.id,
        brandName: brand.name,
        modelId: model.id,
        modelName: model.name,
        title: `CRUD ${shortId}`,
        description: 'CRUD roundtrip test',
        price: 750000,
        year: 2019,
        mileage: 40000,
        bodyType: 'SEDAN',
        fuelType: 'PETROL',
        transmission: 'MANUAL',
        drive: 'FWD',
        color: 'gray',
        condition: 'USED',
        regionId: city.regionId,
        regionName: city.region.name,
        cityId: city.id,
        cityName: city.name,
        attributes: {},
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
      select: { id: true },
    });
    createdListingIds.push(listing.id);

    await queue!.add(
      'crud',
      {
        listingId: listing.id,
        promotions: [],
        reason: 'CRUD',
        action: 'upsert',
      },
      { jobId: `crud-upsert-${listing.id}-${Date.now()}` },
    );

    await waitUntil(async () => {
      try {
        await meili.listings().getDocument(listing.id);
        return true;
      } catch {
        return false;
      }
    }, TASK_TIMEOUT);

    const upserted = await meili.listings().getDocument<Record<string, unknown>>(listing.id);
    expect(upserted.id).toBe(listing.id);

    await queue!.add(
      'crud',
      {
        listingId: listing.id,
        promotions: [],
        reason: 'CRUD',
        action: 'delete',
      },
      { jobId: `crud-delete-${listing.id}-${Date.now()}` },
    );

    await waitUntil(async () => {
      try {
        await meili.listings().getDocument(listing.id);
        return false;
      } catch {
        return true;
      }
    }, TASK_TIMEOUT);

    await expect(meili.listings().getDocument(listing.id)).rejects.toThrow();
  });
});
