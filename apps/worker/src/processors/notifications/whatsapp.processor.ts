// [track-H] WhatsApp-канал.

import { NOTIFICATION_QUEUES, WhatsappNotificationJob } from '@avto05/validators';
import { Worker, type Job } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import {
  WhatsappNotifyProvider,
  type GreenApiNotifyConfig,
  RateLimitError,
} from '../../services/providers/whatsapp-notify.js';

export interface NotificationsWhatsappDeps {
  redis: Redis;
  logger: Logger;
  greenApi: GreenApiNotifyConfig;
  // [worker-audit] dedicated connection per Worker
  createWorkerConnection?: () => Redis;
}

export function createNotificationsWhatsappWorker(deps: NotificationsWhatsappDeps): Worker {
  const provider = new WhatsappNotifyProvider(deps.greenApi, deps.redis, deps.logger);
  const worker = new Worker(
    NOTIFICATION_QUEUES.whatsapp,
    async (job: Job) => {
      const parsed = WhatsappNotificationJob.safeParse(job.data);
      if (!parsed.success) {
        deps.logger.error({ err: parsed.error.message, jobId: job.id }, 'invalid whatsapp job');
        return;
      }
      try {
        await provider.send(parsed.data.phone, parsed.data.text);
      } catch (err) {
        if (err instanceof RateLimitError) {
          // Bull сам ретрайнет с backoff, но возвращаем явный rate-error чтобы
          // failed-job-метрика не алертила (это ожидаемое replay).
          await job.moveToDelayed(Date.now() + err.retryAfterMs, job.token);
          throw err;
        }
        throw err;
      }
    },
    { connection: deps.createWorkerConnection?.() ?? deps.redis, concurrency: 1 },
  );
  worker.on('failed', (job, err) => {
    deps.logger.error(
      { queue: NOTIFICATION_QUEUES.whatsapp, jobId: job?.id ?? '?', err: err.message },
      'whatsapp channel failed',
    );
  });
  return worker;
}
