// [worker-audit] Runtime-smoke: подтверждает, что dedicated worker-connection
// фикс реально подключает bull:*:events subscriber и что Worker обрабатывает
// >=5 job'ов подряд без зависания (раньше на shared connection subscriber
// ломался после первого blocking call и Worker брал ровно 1 job, потом висел).
//
// Запуск: node --env-file=../../.env --import tsx/esm scripts/smoke-worker-audit.ts
//
// Сценарий:
//   1. Поднять review-rating Worker через тот же createReviewRatingWorker,
//      что используется в apps/worker/main.ts, с реальной dedicated connection.
//   2. Подать N job'ов (N=8) подряд в Queue review.rating-recalc.
//   3. Ожидать completed события по каждому job'у с таймаутом.
//   4. Вывести 'PASS' только если все N обработаны.

import { PrismaClient } from '@avto05/db';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import pino from 'pino';

import {
  REVIEW_RATING_RECALC_QUEUE,
  createReviewRatingWorker,
} from '../src/processors/review-rating.processor.js';
import { createWorkerConnectionRegistry } from '../src/queue/worker-connection.js';

const N = 8;
const TIMEOUT_MS = 30_000;

async function main(): Promise<void> {
  const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
  const redis = new Redis(redisUrl, { maxRetriesPerRequest: null });
  const workerConnections = createWorkerConnectionRegistry(redisUrl);
  const logger = pino({ level: 'info' });
  const prisma = new PrismaClient();
  await prisma.$connect();

  const user = await prisma.user.findFirst();
  if (!user) {
    console.error('[smoke] требуется хотя бы один User (pnpm --filter @avto05/db seed:dev)');
    process.exit(2);
  }

  const worker = createReviewRatingWorker({
    redis,
    prisma,
    logger,
    createWorkerConnection: () => workerConnections.create(),
  });

  const queue = new Queue(REVIEW_RATING_RECALC_QUEUE, { connection: redis });

  await worker.waitUntilReady();

  const runId = `${Date.now()}`;
  const completed = new Set<string>();
  const failed: Array<{ id: string; err: string }> = [];
  worker.on('completed', (job) => {
    completed.add(job.id!);
    console.log(`[smoke] completed ${job.id} (${completed.size}/${N})`);
  });
  worker.on('failed', (job, err) => {
    failed.push({ id: job?.id ?? '?', err: err.message });
  });

  for (let i = 0; i < N; i++) {
    const jobId = `smk-${runId}-${i}`;
    await queue.add(
      'recalc',
      {
        reviewId: `smk-review-${i}`,
        targetUserId: user.id,
        reason: 'BACKFILL' as const,
      },
      { jobId },
    );
  }
  console.log(`[smoke] enqueued ${N} jobs, waiting up to ${TIMEOUT_MS}ms`);

  const deadline = Date.now() + TIMEOUT_MS;
  while (completed.size < N && failed.length === 0 && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 100));
  }

  let exitCode = 0;
  if (completed.size >= N) {
    console.log(`[smoke] PASS: ${completed.size}/${N} jobs processed без зависания Worker'а`);
  } else {
    console.error(
      `[smoke] FAIL: processed=${completed.size}/${N}, failed=${failed.length}`,
      failed,
    );
    exitCode = 1;
  }

  await worker.close();
  await queue.close();
  await workerConnections.closeAll();
  await redis.quit();
  await prisma.$disconnect();
  process.exit(exitCode);
}

main().catch((err) => {
  console.error('[smoke] failed:', err);
  process.exit(1);
});
