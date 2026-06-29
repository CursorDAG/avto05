// [track-K] Antifraud worker entrypoint — собирает три процессора в один
// runtime, регистрируется в apps/worker/src/main.ts.

import type { PrismaClient } from '@avto05/db';
import type { Worker } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import { loadAntifraudConfig, type AntifraudConfig } from './config.js';
import { createAntifraudPhashWorker } from './phash.processor.js';
import { createAntifraudScoringWorker } from './scoring.processor.js';
import { createAntifraudTextWorker } from './text.processor.js';

export interface AntifraudRuntime {
  workers: Worker[];
  config: AntifraudConfig;
  close(): Promise<void>;
}

export function startAntifraudRuntime(deps: {
  redis: Redis;
  prisma: PrismaClient;
  logger: Logger;
  // [worker-audit] dedicated connection per Worker; см. queue/worker-connection.ts
  createWorkerConnection?: () => Redis;
}): AntifraudRuntime {
  const config = loadAntifraudConfig();
  const phash = createAntifraudPhashWorker({ ...deps, config });
  const text = createAntifraudTextWorker({ ...deps, config });
  const scoring = createAntifraudScoringWorker({ ...deps, config });
  const workers: Worker[] = [phash, text, scoring];
  return {
    workers,
    config,
    async close() {
      await Promise.all(workers.map((w) => w.close()));
    },
  };
}

export { loadAntifraudConfig };
export type { AntifraudConfig };
