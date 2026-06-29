// [track-K] Antifraud Text-dedup processor (K2).
// Считает SimHash описания свежезасабмиченного листинга, сравнивает с
// существующими PUBLISHED/SUBMITTED листингами, при Hamming ≤ FRAUD_TEXT_SIMHASH_THRESHOLD
// → FraudReport(TEXT_DUPLICATE). Очень коротких описаний (< FRAUD_TEXT_MIN_LENGTH)
// не индексируем — слишком много false-positive.

import type { Prisma, PrismaClient } from '@avto05/db';
import { ANTIFRAUD_QUEUES, type AntifraudTextJob } from '@avto05/validators';
import { Worker } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import type { AntifraudConfig } from './config.js';
import { computeSimHash, simhashHamming } from './simhash.js';

interface Deps {
  redis: Redis;
  prisma: PrismaClient;
  logger: Logger;
  config: AntifraudConfig;
  // [worker-audit] dedicated connection per Worker
  createWorkerConnection?: () => Redis;
}

export function createAntifraudTextWorker(deps: Deps): Worker<AntifraudTextJob> {
  const log = deps.logger.child({ queue: ANTIFRAUD_QUEUES.text });
  const worker = new Worker<AntifraudTextJob>(
    ANTIFRAUD_QUEUES.text,
    async (job) => processTextJob(job.data, deps, log),
    { connection: deps.createWorkerConnection?.() ?? deps.redis, concurrency: 4 },
  );
  worker.on('failed', (job, err) =>
    log.error({ jobId: job?.id, err: err.message }, 'antifraud-text failed'),
  );
  worker.on('completed', (job) =>
    log.debug({ jobId: job.id, listingId: job.data.listingId }, 'antifraud-text done'),
  );
  return worker;
}

export async function processTextJob(
  data: AntifraudTextJob,
  deps: Pick<Deps, 'prisma' | 'config'>,
  log: Logger,
): Promise<void> {
  const listing = await deps.prisma.listing.findUnique({
    where: { id: data.listingId },
    select: { id: true, description: true, contentHash: true, authorId: true },
  });
  if (!listing) return;
  if (!listing.description || listing.description.length < deps.config.textMinLength) {
    log.debug({ listingId: data.listingId }, 'text: description too short, skip');
    return;
  }

  const simhash = computeSimHash(listing.description);

  if (listing.contentHash !== simhash) {
    await deps.prisma.listing.update({
      where: { id: listing.id },
      data: { contentHash: simhash },
    });
  }

  const candidates = await deps.prisma.listing.findMany({
    where: {
      id: { not: listing.id },
      contentHash: { not: null },
      status: { in: ['PUBLISHED', 'SUBMITTED', 'NEEDS_HUMAN', 'AUTO_APPROVED'] },
    },
    select: { id: true, contentHash: true, authorId: true },
    take: deps.config.textScanLimit,
    orderBy: { updatedAt: 'desc' },
  });

  const matches = candidates
    .filter((c) => c.contentHash && c.contentHash.length === simhash.length)
    .map((c) => ({
      listingId: c.id,
      authorId: c.authorId,
      distance: simhashHamming(c.contentHash as string, simhash),
    }))
    .filter((m) => m.distance <= deps.config.textSimhashThreshold)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 5);

  if (matches.length === 0) {
    log.debug(
      { listingId: data.listingId, scanned: candidates.length },
      'text: no duplicates above threshold',
    );
    return;
  }

  const dedupeKey = `text:${listing.id}`;
  const existing = await deps.prisma.fraudReport.findFirst({
    where: {
      type: 'TEXT_DUPLICATE',
      status: { in: ['OPEN', 'IN_REVIEW'] },
      payload: { path: ['dedupeKey'], equals: dedupeKey },
    },
    select: { id: true },
  });
  if (existing) return;

  const severity = matches[0]!.distance <= 2 ? 'HIGH' : 'MEDIUM';
  const payload: Prisma.InputJsonValue = {
    dedupeKey,
    listingId: listing.id,
    authorId: listing.authorId,
    simhash,
    threshold: deps.config.textSimhashThreshold,
    matches: matches.map((m) => ({
      listingId: m.listingId,
      authorId: m.authorId,
      distance: m.distance,
    })),
  };

  const report = await deps.prisma.fraudReport.create({
    data: {
      type: 'TEXT_DUPLICATE',
      severity,
      payload,
      listingId: listing.id,
      userId: listing.authorId,
    },
    select: { id: true },
  });
  log.info(
    {
      reportId: report.id,
      listingId: listing.id,
      matches: matches.length,
      bestDistance: matches[0]!.distance,
    },
    'text duplicate report created',
  );
}
