// [track-H] Bootstrap-фабрика всех notification worker'ов.
// Используется apps/worker/src/main.ts (отдельный процесс) И apps/api/src/modules/notifications/inline-worker.host.ts (WORKER_INLINE=1).

import type { PrismaClient } from '@avto05/db';
import type { Worker } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import type { TelegramConfig } from '../../services/providers/telegram.js';
import type { UniSenderConfig } from '../../services/providers/unisender.js';
import type { VapidConfig } from '../../services/providers/webpush.js';
import type { GreenApiNotifyConfig } from '../../services/providers/whatsapp-notify.js';

import { createNotificationsEmailWorker } from './email.processor.js';
import { createNotificationsEventsWorker } from './events.processor.js';
import { createNotificationsPushWorker } from './push.processor.js';
import { createNotificationsTelegramWorker } from './telegram.processor.js';
import { createNotificationsWhatsappWorker } from './whatsapp.processor.js';

export interface NotificationsRuntimeConfig {
  redis: Redis;
  prisma: PrismaClient;
  logger: Logger;
  unisender: UniSenderConfig;
  greenApi: GreenApiNotifyConfig;
  vapid: VapidConfig | null;
  telegram: TelegramConfig;
  fromEmail: string;
  // [worker-audit] dedicated connection per Worker; см. queue/worker-connection.ts
  createWorkerConnection?: () => Redis;
}

export interface NotificationsRuntime {
  workers: Worker[];
  close(): Promise<void>;
}

export function startNotificationsRuntime(cfg: NotificationsRuntimeConfig): NotificationsRuntime {
  const workers: Worker[] = [
    createNotificationsEventsWorker({
      redis: cfg.redis,
      prisma: cfg.prisma,
      logger: cfg.logger,
      fromEmail: cfg.fromEmail,
      createWorkerConnection: cfg.createWorkerConnection,
    }),
    createNotificationsEmailWorker({
      redis: cfg.redis,
      logger: cfg.logger,
      unisender: cfg.unisender,
      createWorkerConnection: cfg.createWorkerConnection,
    }),
    createNotificationsWhatsappWorker({
      redis: cfg.redis,
      logger: cfg.logger,
      greenApi: cfg.greenApi,
      createWorkerConnection: cfg.createWorkerConnection,
    }),
    createNotificationsPushWorker({
      redis: cfg.redis,
      prisma: cfg.prisma,
      logger: cfg.logger,
      vapid: cfg.vapid,
      createWorkerConnection: cfg.createWorkerConnection,
    }),
    createNotificationsTelegramWorker({
      redis: cfg.redis,
      prisma: cfg.prisma,
      logger: cfg.logger,
      telegram: cfg.telegram,
      createWorkerConnection: cfg.createWorkerConnection,
    }),
  ];

  return {
    workers,
    async close() {
      await Promise.all(workers.map((w) => w.close()));
    },
  };
}

// Контракт VAPID: канонические VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY /
// VAPID_SUBJECT, legacy WEB_PUSH_VAPID_PUBLIC / WEB_PUSH_VAPID_PRIVATE
// оставлены для уже настроенных .env. Пустая пара = канал выключен (dev/CI).
export function vapidConfigFromEnv(env: NodeJS.ProcessEnv): VapidConfig | null {
  const publicKey = (env.VAPID_PUBLIC_KEY || env.WEB_PUSH_VAPID_PUBLIC || '').trim();
  const privateKey = (env.VAPID_PRIVATE_KEY || env.WEB_PUSH_VAPID_PRIVATE || '').trim();
  if (!publicKey || !privateKey) return null;
  return {
    publicKey,
    privateKey,
    subject: (env.VAPID_SUBJECT || '').trim() || 'mailto:avto05@3k.su',
  };
}

export function notificationsConfigFromEnv(env: NodeJS.ProcessEnv): {
  unisender: UniSenderConfig;
  greenApi: GreenApiNotifyConfig;
  vapid: VapidConfig | null;
  telegram: TelegramConfig;
  fromEmail: string;
} {
  const fromRaw = env.SMTP_FROM ?? 'Avto05 <avto05@3k.su>';
  const m = /^(.*?)\s*<(.+)>$/.exec(fromRaw);
  const fromName = m?.[1]?.trim() || 'Avto05';
  const fromEmail = m?.[2]?.trim() || fromRaw;

  const vapid = vapidConfigFromEnv(env);

  return {
    unisender: {
      apiKey: env.UNISENDER_API_KEY || env.UNISENDER_GO_API_KEY || '',
      apiUrl: env.UNISENDER_GO_API_URL || 'https://go1.unisender.ru/ru/transactional/api/v1',
      fromEmail,
      fromName,
    },
    greenApi: {
      host: env.GREEN_API_HOST || 'http://localhost:3030',
      instanceId: env.GREEN_API_INSTANCE_ID || 'mock-instance',
      token: env.GREEN_API_TOKEN || 'mock-token',
      timeoutMs: Number(env.GREEN_API_TIMEOUT_MS || 5000),
      ratePerMinute: Number(env.WHATSAPP_NOTIFY_RATE_PER_MINUTE || 10),
    },
    vapid,
    telegram: { botToken: env.TELEGRAM_BOT_TOKEN || '' },
    fromEmail,
  };
}
