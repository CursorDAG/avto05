import type { PrismaClient } from '@avto05/db';
import { QUEUES, type ListingImageJobData } from '@avto05/types';
import { ANTIFRAUD_QUEUES, type AntifraudPhashJob } from '@avto05/validators';
import { Queue, Worker } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import type { WorkerEnv } from '../config/env.js';
import { computeDHash, hammingDistance } from '../services/dhash.js';
import {
  processImage,
  variantKey,
} from '../services/image-pipeline.js';
import { WorkerStorage } from '../services/storage.js';

interface ProcessorDeps {
  redis: Redis;
  prisma: PrismaClient;
  logger: Logger;
  env: WorkerEnv;
  storage?: WorkerStorage;
  // [worker-audit] Worker'у нужен dedicated ioredis (см. queue/worker-connection.ts).
  // Поле опциональное только ради backward-compat с inline-host'ами apps/api,
  // которые шарят connection — там фикс отдельным треком.
  createWorkerConnection?: () => Redis;
}

// [track-K] Локальная очередь-продьюсер для antifraud-phash. Создаётся один
// раз на воркер-процесс (BullMQ кеширует connection), закрывается вместе с
// воркером в shutdown.
let antifraudPhashQueue: Queue<AntifraudPhashJob> | null = null;
function getAntifraudPhashQueue(redis: Redis): Queue<AntifraudPhashJob> {
  antifraudPhashQueue ??= new Queue<AntifraudPhashJob>(ANTIFRAUD_QUEUES.phash, {
    connection: redis,
    defaultJobOptions: {
      attempts: 5,
      backoff: { type: 'exponential' as const, delay: 2000 },
      removeOnComplete: { count: 200 },
      removeOnFail: { age: 7 * 24 * 3600 },
    },
  });
  return antifraudPhashQueue;
}

export function createListingImageWorker(deps: ProcessorDeps): Worker<ListingImageJobData> {
  const storage = deps.storage ?? new WorkerStorage(deps.env);
  const log = deps.logger.child({ queue: QUEUES.listingImage });

  // [track-K] Прогреваем продьюсер antifraud-phash, чтобы первая job-публикация
  // не платила connect-латенси под нагрузкой.
  getAntifraudPhashQueue(deps.redis);

  const worker = new Worker<ListingImageJobData>(
    QUEUES.listingImage,
    async (job) => processListingImageJob(job.data, deps.prisma, storage, deps.env, log, deps.redis),
    {
      connection: deps.createWorkerConnection?.() ?? deps.redis,
      concurrency: deps.env.WORKER_CONCURRENCY,
    },
  );

  worker.on('failed', (job, err) => {
    log.error(
      { jobId: job?.id, photoId: job?.data.photoId, err: err.message },
      'listing.image job failed',
    );
  });
  worker.on('completed', (job) => {
    log.debug({ jobId: job.id, photoId: job.data.photoId }, 'listing.image job done');
  });

  return worker;
}

export async function processListingImageJob(
  data: ListingImageJobData,
  prisma: PrismaClient,
  storage: WorkerStorage,
  env: WorkerEnv,
  log: Logger,
  redis?: Redis,
): Promise<void> {
  const { listingId, photoId, fileKey } = data;

  const photo = await prisma.listingPhoto.findUnique({ where: { id: photoId } });
  if (!photo || photo.listingId !== listingId) {
    log.warn({ photoId }, 'photo missing or mismatched listing — skipping');
    return;
  }

  const original = await storage.download(fileKey);
  const dhash = await computeDHash(original);

  const localDup = await prisma.listingPhoto.findFirst({
    where: {
      listingId,
      pHash: dhash,
      id: { not: photoId },
    },
    select: { id: true },
  });
  if (localDup) {
    log.info({ photoId, dupOf: localDup.id }, 'duplicate within listing, dropping');
    await prisma.listingPhoto.delete({ where: { id: photoId } });
    return;
  }

  const processed = await processImage(original, env);

  const uploads: Array<Promise<void>> = [];
  let cardAvifKey: string | null = null;
  let thumbWebpKey: string | null = null;

  for (const v of processed.variants) {
    const key = variantKey(fileKey, v.variant, v.format);
    uploads.push(storage.upload(key, v.buffer, v.contentType));
    if (v.variant === 'card' && v.format === 'avif') cardAvifKey = key;
    if (v.variant === 'thumb' && v.format === 'webp') thumbWebpKey = key;
  }
  await Promise.all(uploads);

  const fullCard = processed.variants.find(
    (v) => v.variant === 'card' && v.format === 'jpeg',
  );

  await prisma.listingPhoto.update({
    where: { id: photoId },
    data: {
      url: storage.publicUrl(cardAvifKey ?? fileKey),
      thumbUrl: storage.publicUrl(thumbWebpKey ?? fileKey),
      width: fullCard?.width ?? processed.width,
      height: fullCard?.height ?? processed.height,
      pHash: dhash,
      exifStripped: true,
    },
  });

  const crossDupCandidates = await prisma.listingPhoto.findMany({
    where: { listingId: { not: listingId }, pHash: { not: '' } },
    select: { id: true, listingId: true, pHash: true },
    take: 5000,
  });
  const crossDup = crossDupCandidates.find(
    (c) => hammingDistance(c.pHash, dhash) <= env.LISTING_PHOTO_DHASH_DUP_THRESHOLD,
  );
  if (crossDup) {
    await prisma.listingHistory.create({
      data: {
        listingId,
        action: 'POSSIBLE_DUPLICATE_PHOTO',
        toState: {
          photoId,
          dupPhotoId: crossDup.id,
          dupListingId: crossDup.listingId,
          pHash: dhash,
          dupPHash: crossDup.pHash,
          threshold: env.LISTING_PHOTO_DHASH_DUP_THRESHOLD,
        },
      },
    });
  }

  // [track-K] Пост-обработка: эмитим antifraud-phash job. Сам матч против
  // других объявлений переводим в FraudReport (PHOTO_DUPLICATE) уже в
  // antifraud-phash процессоре, у которого собственный, отдельный порог
  // (PHASH_DUPLICATE_THRESHOLD), как правило мягче, чем встроенный
  // LISTING_PHOTO_DHASH_DUP_THRESHOLD.
  if (redis) {
    try {
      await getAntifraudPhashQueue(redis).add(
        'phash-check',
        { photoId, listingId },
        { jobId: `phash-${photoId}` },
      );
    } catch (err) {
      log.warn({ photoId, err: (err as Error).message }, 'antifraud-phash enqueue failed');
    }
  }
}
