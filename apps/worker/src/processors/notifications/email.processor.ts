// [track-H] Email-канал worker'а уведомлений. Принимает готовый payload (subject/html/text)
// и шлёт через UniSenderEmailProvider.

import { NOTIFICATION_QUEUES, EmailNotificationJob } from '@avto05/validators';
import { Worker, type Job } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import { UniSenderEmailProvider, type UniSenderConfig } from '../../services/providers/unisender.js';

export interface NotificationsEmailDeps {
  redis: Redis;
  logger: Logger;
  unisender: UniSenderConfig;
  // [worker-audit] dedicated connection per Worker
  createWorkerConnection?: () => Redis;
}

export function createNotificationsEmailWorker(deps: NotificationsEmailDeps): Worker {
  const provider = new UniSenderEmailProvider(deps.unisender, deps.logger);
  const worker = new Worker(
    NOTIFICATION_QUEUES.email,
    async (job: Job) => {
      const parsed = EmailNotificationJob.safeParse(job.data);
      if (!parsed.success) {
        deps.logger.error({ err: parsed.error.message, jobId: job.id }, 'invalid email job');
        return;
      }
      await provider.send(parsed.data);
    },
    { connection: deps.createWorkerConnection?.() ?? deps.redis, concurrency: 4 },
  );
  worker.on('failed', (job, err) => {
    deps.logger.error(
      { queue: NOTIFICATION_QUEUES.email, jobId: job?.id ?? '?', err: err.message },
      'email channel failed',
    );
  });
  return worker;
}
