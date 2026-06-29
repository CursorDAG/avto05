// [track-H] Telegram канал. При 403 (бот заблокирован) — сбрасываем chatId.

import type { PrismaClient } from '@avto05/db';
import { NOTIFICATION_QUEUES, TelegramNotificationJob } from '@avto05/validators';
import { Worker, type Job } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import {
  TelegramProvider,
  TelegramBlockedError,
  type TelegramConfig,
} from '../../services/providers/telegram.js';

export interface NotificationsTelegramDeps {
  redis: Redis;
  logger: Logger;
  prisma: PrismaClient;
  telegram: TelegramConfig;
  // [worker-audit] dedicated connection per Worker
  createWorkerConnection?: () => Redis;
}

export function createNotificationsTelegramWorker(deps: NotificationsTelegramDeps): Worker {
  const provider = new TelegramProvider(deps.telegram, deps.logger);
  const worker = new Worker(
    NOTIFICATION_QUEUES.telegram,
    async (job: Job) => {
      const parsed = TelegramNotificationJob.safeParse(job.data);
      if (!parsed.success) {
        deps.logger.error({ err: parsed.error.message, jobId: job.id }, 'invalid telegram job');
        return;
      }
      const { chatId, text } = parsed.data;
      try {
        await provider.sendMessage(chatId, text);
      } catch (err) {
        if (err instanceof TelegramBlockedError) {
          await deps.prisma.notificationPreference.updateMany({
            where: { telegramChatId: chatId },
            data: { telegram: false, telegramChatId: null },
          });
          deps.logger.info({ chatId: maskChatId(chatId) }, 'telegram bot blocked — chatId cleared');
          return;
        }
        throw err;
      }
    },
    { connection: deps.createWorkerConnection?.() ?? deps.redis, concurrency: 4 },
  );
  worker.on('failed', (job, err) => {
    deps.logger.error(
      { queue: NOTIFICATION_QUEUES.telegram, jobId: job?.id ?? '?', err: err.message },
      'telegram channel failed',
    );
  });
  return worker;
}

function maskChatId(chatId: string): string {
  return chatId.length > 4 ? `${chatId.slice(0, 2)}***${chatId.slice(-2)}` : '***';
}
