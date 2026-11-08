// [track-H] Web Push канал. Достаёт все WEB device tokens юзера, шлёт push.
// При 404/410 (subscription gone) — удаляет device.

import type { PrismaClient } from '@avto05/db';
import { NOTIFICATION_QUEUES, PushNotificationJob } from '@avto05/validators';
import { Worker, type Job } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import {
  WebPushProvider,
  SubscriptionGoneError,
  type VapidConfig,
  type WebPushSubscription,
} from '../../services/providers/webpush.js';

export interface NotificationsPushDeps {
  redis: Redis;
  logger: Logger;
  prisma: PrismaClient;
  vapid: VapidConfig | null;
  // [worker-audit] dedicated connection per Worker
  createWorkerConnection?: () => Redis;
}

export function createNotificationsPushWorker(deps: NotificationsPushDeps): Worker {
  const provider = new WebPushProvider(deps.vapid, deps.logger);
  if (!provider.isAvailable()) {
    deps.logger.warn(
      { queue: NOTIFICATION_QUEUES.push },
      'web push channel disabled: VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY not configured',
    );
  }

  const worker = new Worker(
    NOTIFICATION_QUEUES.push,
    async (job: Job) => {
      const parsed = PushNotificationJob.safeParse(job.data);
      if (!parsed.success) {
        deps.logger.error({ err: parsed.error.message, jobId: job.id }, 'invalid push job');
        return;
      }
      const data = parsed.data;
      const devices = await deps.prisma.deviceToken.findMany({
        where: { userId: data.userId, platform: 'WEB' },
      });
      for (const device of devices) {
        const sub = parseSubscription(device.token);
        if (!sub) continue;
        try {
          await provider.send(sub, {
            title: data.title,
            body: data.body,
            ...(data.url ? { url: data.url } : {}),
          });
        } catch (err) {
          if (err instanceof SubscriptionGoneError) {
            // deleteMany вместо delete: параллельный job мог уже удалить device,
            // P2025 от delete уронил бы весь job без пользы.
            await deps.prisma.deviceToken.deleteMany({ where: { id: device.id } });
            deps.logger.info({ deviceId: device.id }, 'web push subscription gone — removed');
            continue;
          }
          throw err;
        }
      }
    },
    { connection: deps.createWorkerConnection?.() ?? deps.redis, concurrency: 4 },
  );
  worker.on('failed', (job, err) => {
    deps.logger.error(
      { queue: NOTIFICATION_QUEUES.push, jobId: job?.id ?? '?', err: err.message },
      'push channel failed',
    );
  });
  return worker;
}

function parseSubscription(raw: string): WebPushSubscription | null {
  try {
    const obj = JSON.parse(raw) as WebPushSubscription;
    if (!obj.endpoint || !obj.keys?.p256dh || !obj.keys?.auth) return null;
    return obj;
  } catch {
    return null;
  }
}
