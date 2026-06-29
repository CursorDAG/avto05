// [track-K] Antifraud pHash processor (K1).
// Перепроверяет pHash сохранённого фото против всех остальных
// `ListingPhoto.pHash` с порогом PHASH_DUPLICATE_THRESHOLD (default 8).
// На совпадение создаёт FraudReport(type=PHOTO_DUPLICATE), идемпотентно.
// jobId формат `phash-<photoId>`, без двоеточий (см. AGENT_GUIDE 17a).

import type { PrismaClient, Prisma } from '@avto05/db';
import { ANTIFRAUD_QUEUES, type AntifraudPhashJob } from '@avto05/validators';
import { Worker } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import { hammingDistance } from '../../services/dhash.js';

import type { AntifraudConfig } from './config.js';

interface Deps {
  redis: Redis;
  prisma: PrismaClient;
  logger: Logger;
  config: AntifraudConfig;
  // [worker-audit] dedicated connection per Worker
  createWorkerConnection?: () => Redis;
}

export function createAntifraudPhashWorker(deps: Deps): Worker<AntifraudPhashJob> {
  const log = deps.logger.child({ queue: ANTIFRAUD_QUEUES.phash });
  const worker = new Worker<AntifraudPhashJob>(
    ANTIFRAUD_QUEUES.phash,
    async (job) => processPhashJob(job.data, deps, log),
    { connection: deps.createWorkerConnection?.() ?? deps.redis, concurrency: 4 },
  );
  worker.on('failed', (job, err) =>
    log.error({ jobId: job?.id, err: err.message }, 'antifraud-phash failed'),
  );
  worker.on('completed', (job) =>
    log.debug({ jobId: job.id, photoId: job.data.photoId }, 'antifraud-phash done'),
  );
  return worker;
}

export async function processPhashJob(
  data: AntifraudPhashJob,
  deps: Pick<Deps, 'prisma' | 'config'>,
  log: Logger,
): Promise<void> {
  const photo = await deps.prisma.listingPhoto.findUnique({
    where: { id: data.photoId },
    select: { id: true, listingId: true, pHash: true },
  });
  if (!photo || !photo.pHash) {
    log.debug({ photoId: data.photoId }, 'phash: photo missing or pHash empty, skip');
    return;
  }

  const candidates = await deps.prisma.listingPhoto.findMany({
    where: {
      listingId: { not: photo.listingId },
      pHash: { not: '' },
    },
    select: { id: true, listingId: true, pHash: true },
    take: deps.config.phashScanLimit,
  });

  const matches = candidates
    .map((c) => ({
      photoId: c.id,
      listingId: c.listingId,
      pHash: c.pHash,
      distance: hammingDistance(c.pHash, photo.pHash),
    }))
    .filter((m) => m.distance <= deps.config.phashDuplicateThreshold)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 5);

  if (matches.length === 0) {
    log.debug(
      { photoId: photo.id, scanned: candidates.length },
      'phash: no duplicates above threshold',
    );
    return;
  }

  const dedupeKey = `phash:${photo.id}`;
  const existing = await deps.prisma.fraudReport.findFirst({
    where: {
      type: 'PHOTO_DUPLICATE',
      status: { in: ['OPEN', 'IN_REVIEW'] },
      payload: { path: ['dedupeKey'], equals: dedupeKey },
    },
    select: { id: true },
  });
  if (existing) {
    log.debug({ photoId: photo.id, reportId: existing.id }, 'phash: report already exists');
    return;
  }

  const severity = matches[0]!.distance === 0 ? 'HIGH' : 'MEDIUM';
  const payload: Prisma.InputJsonValue = {
    dedupeKey,
    photoId: photo.id,
    listingId: photo.listingId,
    pHash: photo.pHash,
    threshold: deps.config.phashDuplicateThreshold,
    matches: matches.map((m) => ({
      photoId: m.photoId,
      listingId: m.listingId,
      distance: m.distance,
    })),
  };

  const report = await deps.prisma.fraudReport.create({
    data: {
      type: 'PHOTO_DUPLICATE',
      severity,
      payload,
      listingId: photo.listingId,
    },
    select: { id: true },
  });
  log.info(
    {
      reportId: report.id,
      photoId: photo.id,
      matches: matches.length,
      bestDistance: matches[0]!.distance,
    },
    'phash duplicate report created',
  );
}
