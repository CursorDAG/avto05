import { PrismaClient } from '@avto05/db';
import { Redis } from 'ioredis';
import pino from 'pino';

import { startBlurRuntime } from './blur/blur.processor.js';
import { loadEnv } from './config/env.js';
import { startHealthServer } from './health.js';
import { startAntifraudRuntime } from './processors/antifraud/index.js';
import { createPaymentAppliedRuntime } from './processors/billing/payment-applied.processor.js';
import { startListingExpireRuntime } from './processors/listing-expire.processor.js';
import { createListingImageWorker } from './processors/listing-image.processor.js';
import {
  notificationsConfigFromEnv,
  startNotificationsRuntime,
  type NotificationsRuntime,
} from './processors/notifications/index.js';
import { createReviewRatingWorker } from './processors/review-rating.processor.js';
import { createSearchReindexRuntime } from './processors/search-reindex.processor.js';
import { createWorkerConnectionRegistry } from './queue/worker-connection.js';
import { createMeiliClient, meiliConfigFromEnv } from './search/meili-client.js';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const logger = pino({
    level: env.LOG_LEVEL,
    transport:
      env.NODE_ENV === 'production'
        ? undefined
        : {
            target: 'pino-pretty',
            options: { singleLine: true, colorize: true, translateTime: 'SYS:HH:MM:ss' },
          },
  });

  const redis = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    lazyConnect: false,
  });

  // [worker-audit] Reg для dedicated BullMQ Worker connection'ов. Shared `redis`
  // выше оставляем для ping/health и как publisher'а для Queue — он
  // не блокирующий. Каждому Worker'у (13 штук: antifraud×3, billing, listing-expire,
  // listing-image, notifications×5, review-rating, search-reindex) даём свой,
  // чтобы blocking BRPOPLPUSH не ломал subscriber на bull:*:events
  // (root cause Phase 3 #4b apps/api, см. queue.module.ts там же).
  const workerConnections = createWorkerConnectionRegistry(env.REDIS_URL);
  const createWorkerConnection = (): Redis => workerConnections.create();

  const prisma = new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['warn', 'error'],
  });
  await prisma.$connect();

  const imageWorker = createListingImageWorker({
    redis,
    prisma,
    logger,
    env,
    createWorkerConnection,
  });
  const expireRuntime = await startListingExpireRuntime({
    redis,
    prisma,
    logger,
    env,
    createWorkerConnection,
  });
  const reviewRatingWorker = createReviewRatingWorker({
    redis,
    prisma,
    logger,
    createWorkerConnection,
  });
  const paymentAppliedRuntime = createPaymentAppliedRuntime({
    redis,
    prisma,
    logger,
    createWorkerConnection,
  });
  const notificationsRuntime: NotificationsRuntime = startNotificationsRuntime({
    redis,
    prisma,
    logger,
    createWorkerConnection,
    ...notificationsConfigFromEnv(process.env),
  });
  const antifraudRuntime = startAntifraudRuntime({
    redis,
    prisma,
    logger,
    createWorkerConnection,
  });
  const meili = createMeiliClient(meiliConfigFromEnv(process.env));
  const searchReindexRuntime = createSearchReindexRuntime({
    redis,
    prisma,
    logger,
    meili,
    createWorkerConnection,
  });
  const blurRuntime = await startBlurRuntime({
    redis,
    prisma,
    logger,
    env,
    createWorkerConnection,
  });

  const health = startHealthServer(
    env.WORKER_PORT,
    env.WORKER_HOST,
    {
      isReady: async () => {
        try {
          await prisma.$queryRawUnsafe('SELECT 1');
          await redis.ping();
          return true;
        } catch {
          return false;
        }
      },
    },
    logger,
  );

  logger.info(
    {
      queues: [
        imageWorker.name,
        expireRuntime.worker.name,
        reviewRatingWorker.name,
        paymentAppliedRuntime.worker.name,
        ...notificationsRuntime.workers.map((w) => w.name),
        ...antifraudRuntime.workers.map((w) => w.name),
        searchReindexRuntime.worker.name,
        blurRuntime.worker.name,
      ],
      blurMode: blurRuntime.stub ? 'stub' : 'active',
      port: env.WORKER_PORT,
    },
    'worker bootstrapped',
  );

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'worker shutting down');
    health.close();
    await imageWorker.close();
    await expireRuntime.close();
    await reviewRatingWorker.close();
    await paymentAppliedRuntime.close();
    await notificationsRuntime.close();
    await antifraudRuntime.close();
    await searchReindexRuntime.close();
    await blurRuntime.close();
    // [worker-audit] Закрываем dedicated connections ПОСЛЕ Worker.close(),
    // чтобы Worker успел корректно отдать текущий job и отписаться от events.
    await workerConnections.closeAll();
    await redis.quit();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
   
  console.error('Failed to bootstrap worker:', err);
  process.exit(1);
});
