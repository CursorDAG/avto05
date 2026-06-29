import { Inject, Injectable, Logger } from '@nestjs/common';

import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';

export interface SendResult {
  instanceUsed: 'primary' | 'backup';
  messageId: string;
}

interface InstanceCreds {
  instanceId: string;
  token: string;
}

class GreenApiError extends Error {
  constructor(
    message: string,
    public readonly status: number | null,
    public readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'GreenApiError';
  }
}

@Injectable()
export class GreenApiService {
  private readonly logger = new Logger(GreenApiService.name);

  constructor(@Inject(ENV) private readonly env: AppEnv) {}

  // Отправляет сообщение через primary, при retryable-ошибке — через backup.
  // Возвращает имя использованного инстанса. Если оба упали — кидает Error,
  // дальше caller включает email-fallback.
  async send(phone: string, message: string): Promise<SendResult> {
    const primary = this.primaryCreds();
    try {
      const id = await this.callInstance(primary, phone, message);
      return { instanceUsed: 'primary', messageId: id };
    } catch (err) {
      const isRetryable = err instanceof GreenApiError ? err.retryable : true;
      this.logger.warn(
        `green-api primary failed retryable=${isRetryable} error=${(err as Error).message}`,
      );
      if (!isRetryable) throw err;
    }

    const backup = this.backupCreds();
    if (!backup) {
      throw new Error('green-api primary failed and no backup configured');
    }
    const id = await this.callInstance(backup, phone, message);
    return { instanceUsed: 'backup', messageId: id };
  }

  private primaryCreds(): InstanceCreds {
    return { instanceId: this.env.GREEN_API_INSTANCE_ID, token: this.env.GREEN_API_TOKEN };
  }

  private backupCreds(): InstanceCreds | null {
    if (!this.env.GREEN_API_BACKUP_INSTANCE_ID || !this.env.GREEN_API_BACKUP_TOKEN) return null;
    return {
      instanceId: this.env.GREEN_API_BACKUP_INSTANCE_ID,
      token: this.env.GREEN_API_BACKUP_TOKEN,
    };
  }

  private async callInstance(
    creds: InstanceCreds,
    phone: string,
    message: string,
  ): Promise<string> {
    const url = `${this.env.GREEN_API_HOST.replace(/\/$/, '')}/waInstance${creds.instanceId}/sendMessage/${creds.token}`;
    const chatId = phoneToChatId(phone);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.env.GREEN_API_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chatId, message }),
        signal: controller.signal,
      });
    } catch (err) {
      const name = (err as { name?: string }).name;
      const isAbort = name === 'AbortError';
      throw new GreenApiError(
        isAbort ? 'green-api timeout' : `green-api network error: ${(err as Error).message}`,
        null,
        true,
      );
    } finally {
      clearTimeout(timer);
    }
    if (res.status === 429 || res.status >= 500) {
      throw new GreenApiError(`green-api ${res.status}`, res.status, true);
    }
    if (!res.ok) {
      throw new GreenApiError(`green-api ${res.status} (non-retryable)`, res.status, false);
    }
    const json = (await res.json().catch(() => ({}))) as { idMessage?: string };
    if (!json.idMessage) {
      throw new GreenApiError('green-api response without idMessage', res.status, true);
    }
    return json.idMessage;
  }
}

// E.164 → 79280000000@c.us (Green API формат для приватного чата).
function phoneToChatId(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return `${digits}@c.us`;
}
