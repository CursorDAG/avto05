// [track-H] Telegram Bot API — отправка сообщений по chatId привязанного юзера.
// Никакого long-poll здесь: это прямой вызов Bot API.

import type { Logger } from 'pino';

export interface TelegramConfig {
  botToken: string;
  apiUrl?: string;
}

export class TelegramProvider {
  readonly id = 'telegram-bot';
  private readonly base: string;

  constructor(
    private readonly cfg: TelegramConfig,
    private readonly logger: Logger,
  ) {
    this.base = `${cfg.apiUrl ?? 'https://api.telegram.org'}/bot${cfg.botToken}`;
  }

  isAvailable(): boolean {
    return !!this.cfg.botToken;
  }

  async sendMessage(chatId: string, text: string): Promise<void> {
    if (!this.cfg.botToken) {
      this.logger.warn({ chatId: maskChatId(chatId) }, 'telegram disabled — no bot token');
      return;
    }
    const res = await fetch(`${this.base}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
      error_code?: number;
    };
    if (!res.ok || !data.ok) {
      // 403: пользователь заблокировал бота — внешний код должен сбросить chatId.
      if (data.error_code === 403) {
        throw new TelegramBlockedError(data.description ?? 'forbidden');
      }
      throw new Error(
        `telegram sendMessage failed: status=${res.status} code=${data.error_code ?? '-'} desc=${data.description ?? '-'}`,
      );
    }
    this.logger.debug({ chatId: maskChatId(chatId) }, 'telegram message sent');
  }
}

export class TelegramBlockedError extends Error {
  readonly blocked = true;
}

function maskChatId(chatId: string): string {
  return chatId.length > 4 ? `${chatId.slice(0, 2)}***${chatId.slice(-2)}` : '***';
}
