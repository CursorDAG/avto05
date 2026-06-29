import type { PrismaClient } from '@avto05/db';
import { QUEUES, type ListingExpireJobData } from '@avto05/types';
import { Queue, Worker } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import type { WorkerEnv } from '../config/env.js';

interface ProcessorDeps {
  redis: Redis;
  prisma: PrismaClient;
  logger: Logger;
  env: WorkerEnv;
  // [worker-audit] dedicated connection per Worker; см. queue/worker-connection.ts
  createWorkerConnection?: () => Redis;
}

const CHUNK_SIZE = 100;
const SCHEDULER_KEY = 'listing-expire-hourly';
const HOURLY_PATTERN = '0 * * * *';

export interface ListingExpireRuntime {
  worker: Worker<ListingExpireJobData>;
  queue: Queue<ListingExpireJobData>;
  close: () => Promise<void>;
}

export async function startListingExpireRuntime(
  deps: ProcessorDeps,
): Promise<ListingExpireRuntime> {
  const log = deps.logger.child({ queue: QUEUES.listingExpire });

  const queue = new Queue<ListingExpireJobData>(QUEUES.listingExpire, {
    connection: deps.redis,
  });

  const worker = new Worker<ListingExpireJobData>(
    QUEUES.listingExpire,
    async (job) => {
      const result = await runExpireBatch(deps.prisma, deps.env, log);
      log.info(
        {
          jobId: job.id,
          scheduledAt: job.data.scheduledAt,
          ...result,
        },
        'listing.expire batch done',
      );
      return result;
    },
    {
      connection: deps.createWorkerConnection?.() ?? deps.redis,
      concurrency: 1,
    },
  );

  worker.on('failed', (job, err) => {
    log.error({ jobId: job?.id, err: err.message }, 'listing.expire job failed');
  });

  await queue.upsertJobScheduler(
    SCHEDULER_KEY,
    { pattern: HOURLY_PATTERN },
    {
      name: 'expire',
      data: { scheduledAt: new Date().toISOString() },
      opts: {
        removeOnComplete: { age: 24 * 3600, count: 50 },
        removeOnFail: { age: 7 * 24 * 3600, count: 50 },
        attempts: 3,
        backoff: { type: 'exponential', delay: 30_000 },
      },
    },
  );

  return {
    worker,
    queue,
    close: async () => {
      await worker.close();
      await queue.close();
    },
  };
}

export async function runExpireBatch(
  prisma: PrismaClient,
  env: WorkerEnv,
  log: Logger,
): Promise<{ expiredCount: number; chunks: number }> {
  const cutoff = new Date(Date.now() - env.LISTING_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

  let expiredCount = 0;
  let chunks = 0;

  for (;;) {
    const candidates = await prisma.listing.findMany({
      where: {
        status: 'PUBLISHED',
        deletedAt: null,
        publishedAt: { lt: cutoff },
      },
      select: { id: true, publishedAt: true },
      take: CHUNK_SIZE,
      orderBy: { publishedAt: 'asc' },
    });

    if (candidates.length === 0) break;

    const ids = candidates.map((c) => c.id);

    await prisma.$transaction(async (tx) => {
      const updated = await tx.listing.updateMany({
        where: {
          id: { in: ids },
          status: 'PUBLISHED',
          deletedAt: null,
        },
        data: { status: 'EXPIRED' },
      });
      if (updated.count === 0) return;

      const stillExpired = await tx.listing.findMany({
        where: { id: { in: ids }, status: 'EXPIRED' },
        select: { id: true, publishedAt: true },
      });

      for (const row of stillExpired) {
        await tx.listingHistory.create({
          data: {
            listingId: row.id,
            actorId: null,
            actorRole: null,
            action: 'EXPIRED',
            fromState: { status: 'PUBLISHED' },
            toState: {
              status: 'EXPIRED',
              expiryDays: env.LISTING_EXPIRY_DAYS,
              publishedAt: row.publishedAt?.toISOString() ?? null,
            },
            reason: `auto-expired after ${env.LISTING_EXPIRY_DAYS} days`,
          },
        });
      }
      expiredCount += stillExpired.length;
    });

    chunks++;

    if (candidates.length < CHUNK_SIZE) break;
  }

  if (expiredCount > 0) {
    log.info({ expiredCount, chunks }, 'auto-expired published listings');
  }

  return { expiredCount, chunks };
}
