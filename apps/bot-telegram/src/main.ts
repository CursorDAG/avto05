// [track-H] Telegram-бот для Avto05.ru.
//
// Минимальная реализация без telegraf/grammy: сами long-polling getUpdates
// + sendMessage. Когда пользователь шлёт боту команду `/start <CODE>` —
// дёргаем backend `/v1/auth/telegram/finish` для привязки chatId к userId.
// После этого аккаунт получает Telegram уведомления (отправляются worker'ом
// напрямую через Bot API, а не через бота-этого-процесса).

import pino from 'pino';
import { z } from 'zod';

import { loadEnv } from './config/env.js';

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

const TG_API = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}`;

const TgUpdate = z.object({
  update_id: z.number().int(),
  message: z
    .object({
      message_id: z.number().int(),
      chat: z.object({ id: z.union([z.number(), z.string()]) }),
      text: z.string().optional(),
      from: z.object({ username: z.string().optional() }).optional(),
    })
    .optional(),
});
const TgUpdatesResponse = z.object({
  ok: z.boolean(),
  result: z.array(TgUpdate),
});

async function tg<T>(method: string, body: unknown): Promise<T> {
  const res = await fetch(`${TG_API}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { ok: boolean; result: T; description?: string };
  if (!json.ok) throw new Error(`telegram ${method} failed: ${json.description ?? '?'}`);
  return json.result;
}

async function finishLink(code: string, chatId: string): Promise<{ ok: boolean }> {
  const res = await fetch(`${env.TELEGRAM_API_BASE_URL}/auth/telegram/finish`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-bot-secret': env.TELEGRAM_BOT_BACKEND_SECRET,
    },
    body: JSON.stringify({ code, chatId }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    logger.warn({ status: res.status, body: txt.slice(0, 200) }, 'finish-link backend error');
    return { ok: false };
  }
  return { ok: true };
}

async function processMessage(chatId: string, text: string): Promise<void> {
  const startMatch = /^\/start(?:\s+(\S+))?/.exec(text);
  if (startMatch) {
    const code = startMatch[1]?.trim().toUpperCase();
    if (!code) {
      await tg('sendMessage', {
        chat_id: chatId,
        text:
          'Здравствуйте! Это бот Avto05.ru.\n\n' +
          'Чтобы привязать Telegram к вашему аккаунту:\n' +
          '1. Зайдите в Личный кабинет → Уведомления\n' +
          '2. Нажмите "Подключить Telegram"\n' +
          '3. Перейдите по ссылке вида t.me/avto05_bot?start=КОД',
      });
      return;
    }
    const r = await finishLink(code, chatId);
    if (r.ok) {
      await tg('sendMessage', {
        chat_id: chatId,
        text: 'Готово! Telegram привязан к вашему аккаунту Avto05.ru. Уведомления будут приходить сюда.',
      });
    } else {
      await tg('sendMessage', {
        chat_id: chatId,
        text: 'Не получилось привязать. Возможно, код истёк (10 минут) — сгенерируйте новый в Личном кабинете.',
      });
    }
    return;
  }

  if (/^\/help/.test(text)) {
    await tg('sendMessage', {
      chat_id: chatId,
      text: 'Команды:\n/start <код> — привязать аккаунт\n/help — эта справка\n/stop — отписаться',
    });
    return;
  }

  if (/^\/stop/.test(text)) {
    await tg('sendMessage', {
      chat_id: chatId,
      text: 'Отписка делается в Личном кабинете на сайте: avto05.ru/me/notification-preferences',
    });
    return;
  }

  await tg('sendMessage', {
    chat_id: chatId,
    text: 'Не понял команду. Попробуйте /help.',
  });
}

async function poll(): Promise<void> {
  let offset = 0;
  logger.info('telegram bot started, polling...');
  // Long-polling. Telegram держит соединение до 25s.
  for (;;) {
    try {
      const url = `${TG_API}/getUpdates?timeout=25&offset=${offset}`;
      const res = await fetch(url);
      const json = (await res.json()) as unknown;
      const parsed = TgUpdatesResponse.safeParse(json);
      if (!parsed.success) {
        logger.warn({ err: parsed.error.message }, 'getUpdates parse error');
        await sleep(2000);
        continue;
      }
      for (const upd of parsed.data.result) {
        offset = upd.update_id + 1;
        const msg = upd.message;
        if (!msg?.text) continue;
        const chatId = String(msg.chat.id);
        try {
          await processMessage(chatId, msg.text);
        } catch (err) {
          logger.error({ err: (err as Error).message, chatId: maskChatId(chatId) }, 'process message error');
        }
      }
    } catch (err) {
      logger.error({ err: (err as Error).message }, 'getUpdates error');
      await sleep(3000);
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function maskChatId(id: string): string {
  return id.length > 4 ? `${id.slice(0, 2)}***${id.slice(-2)}` : '***';
}

if (!env.TELEGRAM_BOT_TOKEN) {
  logger.warn('TELEGRAM_BOT_TOKEN не задан — бот стартовать не будет (no-op).');
  process.exit(0);
}

poll().catch((err) => {
  logger.fatal({ err: (err as Error).message }, 'bot crashed');
  process.exit(1);
});
