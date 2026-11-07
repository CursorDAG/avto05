// [track-D-phase3] Runtime-smoke: берёт первый PUBLISHED листинг из БД,
// эмитит BullMQ job listing.promotion-changed, поднимает реальный
// search-reindex worker (не inline), ждёт обработки, выводит документ из
// Meili. Запуск: node --env-file=../../.env --import tsx/esm scripts/smoke-reindex.ts

import { PrismaClient } from '@avto05/db';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import pino from 'pino';

import {
  QUEUE_PROMOTION_CHANGED,
  createSearchReindexRuntime,
} from '../src/processors/search-reindex.processor.js';
import { createWorkerConnectionRegistry } from '../src/queue/worker-connection.js';
import { createMeiliClient, meiliConfigFromEnv } from '../src/search/meili-client.js';

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
  const redis = new Redis(redisUrl, {
    maxRetriesPerRequest: null,
  });
  const workerConnections = createWorkerConnectionRegistry(redisUrl);
  const logger = pino({
    level: 'info',
    transport: {
      target: 'pino-pretty',
      options: { singleLine: true, colorize: false, translateTime: 'SYS:HH:MM:ss' },
    },
  });
  const meili = createMeiliClient(meiliConfigFromEnv());

  await prisma.$connect();
  let listing = await prisma.listing.findFirst({
    where: { status: 'PUBLISHED', deletedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  if (!listing) {
    const brand = await prisma.brand.findFirst();
    const model = brand ? await prisma.model.findFirst({ where: { brandId: brand.id } }) : null;
    const city = await prisma.city.findFirst({ include: { region: true } });
    const category = await prisma.category.findFirst();
    const author = await prisma.user.findFirst();
    if (!brand || !model || !city || !category || !author) {
      console.error('[smoke] catalog not seeded (brand/model/city/category/user отсутствует)');
      process.exit(2);
    }
    listing = await prisma.listing.create({
      data: {
        shortId: `SMK${Date.now().toString(36).toUpperCase().slice(-5)}`,
        authorId: author.id,
        categoryId: category.id,
        brandId: brand.id,
        brandName: brand.name,
        modelId: model.id,
        modelName: model.name,
        title: 'Smoke test listing',
        description: 'Создан smoke-reindex.ts для runtime-проверки',
        price: 999000,
        year: 2022,
        mileage: 10000,
        bodyType: 'SEDAN',
        fuelType: 'PETROL',
        transmission: 'AUTOMATIC',
        drive: 'FWD',
        color: 'silver',
        condition: 'USED',
        regionId: city.regionId,
        regionName: city.region.name,
        cityId: city.id,
        cityName: city.name,
        attributes: {},
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
    });
    console.log(`[smoke] created listing ${listing.id} (seed-независимо)`);
  }
  console.log(`[smoke] using listingId=${listing.id} shortId=${listing.shortId}`);

  const runtime = createSearchReindexRuntime({
    redis,
    prisma,
    logger,
    meili,
    createWorkerConnection: () => workerConnections.create(),
  });
  const queue = new Queue(QUEUE_PROMOTION_CHANGED, { connection: redis });

  const topUntil = new Date(Date.now() + 7 * 24 * 3600 * 1000);

  // [contract-change 2026-10-31] Reindex читает relation promotions, поэтому
  // перед эмитом события фиксируем оплаченное продвижение в БД — иначе
  // документ получит promotionRank=0 и smoke ничего не проверит.
  await prisma.listingPromotion.upsert({
    where: { listingId_type: { listingId: listing.id, type: 'TOP' } },
    create: { listingId: listing.id, type: 'TOP', until: topUntil },
    update: { until: topUntil },
  });

  // jobId не должен содержать ':' — BullMQ резервирует его под key-prefix,
  // поэтому срок кодируем epoch-миллисекундами.
  const jobId = `promo-${listing.id}-TOP-${topUntil.getTime()}`;
  await queue.add(
    'changed',
    {
      listingId: listing.id,
      promotions: [{ type: 'TOP', until: topUntil.toISOString() }],
      reason: 'PAID',
    },
    { jobId },
  );
  console.log(`[smoke] BullMQ job added: ${jobId}`);

  const deadline = Date.now() + 20_000;
  let doc: unknown = null;
  while (Date.now() < deadline) {
    try {
      doc = await meili.listings().getDocument(listing.id);
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  if (!doc) {
    console.error('[smoke] document did not appear in Meili in 20s');
  } else {
    console.log('[smoke] document in Meili:');
    console.log(JSON.stringify(doc, null, 2));
  }

  await runtime.close();
  await queue.close();
  await workerConnections.closeAll();
  await redis.quit();
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error('[smoke] failed:', err);
  process.exit(1);
});
