// [track-O4] BullMQ Worker для очереди `photo.blur`. Загружает детекторы
// один раз на процесс (greedy init при старте runtime), далее каждая job'а
// шарит shared state.

import type { PrismaClient } from '@avto05/db';
import { QUEUES, type PhotoBlurJobData } from '@avto05/types';
import { Worker } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import type { WorkerEnv } from '../config/env.js';
import { WorkerStorage } from '../services/storage.js';

import { processBlurJob } from './blur.service.js';
import { loadBlurDetectors, type BlurDetector } from './models.js';

interface BlurRuntimeDeps {
  redis: Redis;
  prisma: PrismaClient;
  logger: Logger;
  env: WorkerEnv;
  storage?: WorkerStorage;
  createWorkerConnection?: () => Redis;
}

export interface BlurRuntime {
  worker: Worker<PhotoBlurJobData>;
  close(): Promise<void>;
  stub: boolean;
  reason?: string;
}

export async function startBlurRuntime(deps: BlurRuntimeDeps): Promise<BlurRuntime> {
  const log = deps.logger.child({ queue: QUEUES.photoBlur });
  const storage = deps.storage ?? new WorkerStorage(deps.env);

  const bundle = await loadBlurDetectors();
  if (bundle.stub) {
    log.warn({ reason: bundle.reason }, 'blur: detectors unavailable, running in stub mode');
  } else if (bundle.reason) {
    log.warn({ reason: bundle.reason }, 'blur: detectors partially available');
  } else {
    log.info({ detectors: bundle.detectors.map((d) => d.kind) }, 'blur: detectors loaded');
  }

  const detectors: BlurDetector[] = bundle.detectors;

  const worker = new Worker<PhotoBlurJobData>(
    QUEUES.photoBlur,
    async (job) => {
      const result = await processBlurJob(job.data, {
        prisma: deps.prisma,
        storage,
        detectors,
        stub: bundle.stub,
        log,
      });
      return result;
    },
    {
      connection: deps.createWorkerConnection?.() ?? deps.redis,
      concurrency: deps.env.WORKER_CONCURRENCY,
    },
  );

  worker.on('failed', (job, err) => {
    log.error(
      { jobId: job?.id, photoId: job?.data.photoId, err: err.message },
      'photo.blur job failed',
    );
  });
  worker.on('completed', (job, res) => {
    log.debug({ jobId: job.id, photoId: job.data.photoId, result: res }, 'photo.blur job done');
  });

  return {
    worker,
    stub: bundle.stub,
    reason: bundle.reason,
    close: async () => {
      await worker.close();
    },
  };
}
