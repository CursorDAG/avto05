// [track-H] Notifications worker: фан-аут domain events на каналы.
//
// Producer (api/другие треки) публикует в `notifications.events`. Этот процессор:
//   1) пишет inbox-запись (Notification) — для UI /me/notifications;
//   2) читает NotificationPreference + ctx (verifiedPhone, web push subscriptions);
//   3) роутит в каналы (resolveChannels) → ставит job в каждую целевую очередь.
//
// Per-channel processors уже сами шлют через провайдеров.

import type { PrismaClient } from '@avto05/db';
import {
  NOTIFICATION_QUEUES,
  NotificationEvent,
  type EmailNotificationJob,
  type PushNotificationJob,
  type TelegramNotificationJob,
  type WhatsappNotificationJob,
} from '@avto05/validators';
import { Worker, Queue, type Job } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import { resolveChannels } from './routing.js';

export interface NotificationsEventsDeps {
  redis: Redis;
  prisma: PrismaClient;
  logger: Logger;
  fromEmail: string;
  // [worker-audit] dedicated connection per Worker
  createWorkerConnection?: () => Redis;
}

export function createNotificationsEventsWorker(deps: NotificationsEventsDeps): Worker {
  const { redis, prisma, logger } = deps;

  const channelQueues = {
    email: new Queue<EmailNotificationJob>(NOTIFICATION_QUEUES.email, { connection: redis }),
    whatsapp: new Queue<WhatsappNotificationJob>(NOTIFICATION_QUEUES.whatsapp, { connection: redis }),
    push: new Queue<PushNotificationJob>(NOTIFICATION_QUEUES.push, { connection: redis }),
    telegram: new Queue<TelegramNotificationJob>(NOTIFICATION_QUEUES.telegram, { connection: redis }),
  };

  const worker = new Worker(
    NOTIFICATION_QUEUES.events,
    async (job: Job) => {
      const parsed = NotificationEvent.safeParse(job.data);
      if (!parsed.success) {
        logger.error({ err: parsed.error.message, jobId: job.id }, 'invalid notification event payload');
        return;
      }
      const event = parsed.data;

      const user = await prisma.user.findUnique({
        where: { id: event.userId },
        select: {
          id: true,
          email: true,
          name: true,
          notificationPreference: true,
        },
      });
      if (!user) {
        logger.warn({ jobId: job.id, type: event.type }, 'event for missing user — skipping');
        return;
      }

      const inbox = await prisma.notification.create({
        data: {
          userId: user.id,
          type: event.type,
          title: event.title,
          body: event.body,
          meta: event.meta as object,
        },
      });

      const verifiedPhoneRow = await prisma.verifiedPhone.findFirst({
        where: { userId: user.id },
        orderBy: { isPrimary: 'desc' },
      });
      const deviceCount = await prisma.deviceToken.count({
        where: { userId: user.id, platform: 'WEB' },
      });

      const channels = resolveChannels({
        eventType: event.type,
        preference: user.notificationPreference,
        ctx: {
          hasVerifiedPhone: Boolean(verifiedPhoneRow),
          hasWebPushSubscription: deviceCount > 0,
        },
      });

      const baseId = `${event.type}-${inbox.id}`;
      const tasks: Array<Promise<unknown>> = [];

      if (channels.email && user.email) {
        const emailJob: EmailNotificationJob = {
          to: user.email,
          subject: event.title,
          html: renderHtml(event.title, event.body),
          text: `${event.title}\n\n${event.body}`,
          template: event.type.toLowerCase(),
          notificationId: inbox.id,
          tags: { type: event.type },
        };
        tasks.push(channelQueues.email.add('email', emailJob, { jobId: `email-${baseId}` }));
      }

      if (channels.whatsapp && verifiedPhoneRow) {
        const waJob: WhatsappNotificationJob = {
          phone: verifiedPhoneRow.phone,
          text: `${event.title}\n${event.body}`,
          notificationId: inbox.id,
        };
        tasks.push(channelQueues.whatsapp.add('whatsapp', waJob, { jobId: `wa-${baseId}` }));
      }

      if (channels.push) {
        const pushJob: PushNotificationJob = {
          userId: user.id,
          title: event.title,
          body: event.body,
          notificationId: inbox.id,
          ...(typeof event.meta?.url === 'string' ? { url: event.meta.url as string } : {}),
        };
        tasks.push(channelQueues.push.add('push', pushJob, { jobId: `push-${baseId}` }));
      }

      if (channels.telegram && user.notificationPreference?.telegramChatId) {
        const tgJob: TelegramNotificationJob = {
          chatId: user.notificationPreference.telegramChatId,
          text: `<b>${escapeHtml(event.title)}</b>\n${escapeHtml(event.body)}`,
          notificationId: inbox.id,
        };
        tasks.push(channelQueues.telegram.add('telegram', tgJob, { jobId: `tg-${baseId}` }));
      }

      await Promise.all(tasks);
      logger.info(
        {
          type: event.type,
          userId: maskId(user.id),
          channels,
        },
        'notification dispatched',
      );
    },
    { connection: deps.createWorkerConnection?.() ?? redis, concurrency: 8 },
  );

  worker.on('failed', (job, err) => {
    logger.error(
      { queue: NOTIFICATION_QUEUES.events, jobId: job?.id ?? '?', err: err.message },
      'notifications events processor failed',
    );
  });

  return worker;
}

function renderHtml(title: string, body: string): string {
  return `<!doctype html><html><body style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#1a1a1a;">
  <div style="font-size:20px;font-weight:700;color:#0b3f8c;">Avto05.ru</div>
  <h1 style="font-size:18px;margin:16px 0 8px;">${escapeHtml(title)}</h1>
  <p style="font-size:15px;line-height:1.55;white-space:pre-wrap;">${escapeHtml(body)}</p>
</body></html>`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function maskId(id: string): string {
  return id.length > 6 ? `${id.slice(0, 4)}***${id.slice(-2)}` : '***';
}
