// [track-H] WhatsApp-уведомления через тот же Green API инстанс что и OTP-верификация.
// Rate-limit (per-instance): 10 сообщений/мин, лучше быть осторожнее. Bullmq имеет
// concurrency=1 на этой очереди + Redis-токенбакет.

import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

export interface GreenApiNotifyConfig {
  host: string;
  instanceId: string;
  token: string;
  timeoutMs: number;
  ratePerMinute: number;
}

export class WhatsappNotifyProvider {
  readonly id = 'green-api-notify';

  constructor(
    private readonly cfg: GreenApiNotifyConfig,
    private readonly redis: Redis,
    private readonly logger: Logger,
  ) {}

  async send(phone: string, text: string): Promise<void> {
    if (!this.cfg.instanceId || this.cfg.instanceId === 'mock-instance') {
      this.logger.warn(
        { phone: maskPhone(phone) },
        'green-api notify disabled (mock instance) — message not sent',
      );
      return;
    }

    await this.assertRate();
    const url = `${this.cfg.host}/waInstance${this.cfg.instanceId}/sendMessage/${this.cfg.token}`;
    const chatId = phone.replace(/^\+/, '') + '@c.us';
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), this.cfg.timeoutMs);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chatId, message: text }),
        signal: ac.signal,
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`green-api notify failed: status=${res.status} body=${txt.slice(0, 200)}`);
      }
      this.logger.debug({ phone: maskPhone(phone) }, 'whatsapp notify sent');
    } finally {
      clearTimeout(t);
    }
  }

  private async assertRate(): Promise<void> {
    const key = 'wa:notify:rate';
    const window = 60;
    const count = await this.redis.incr(key);
    if (count === 1) await this.redis.expire(key, window);
    if (count > this.cfg.ratePerMinute) {
      const ttl = await this.redis.ttl(key);
      const wait = Math.max(1, ttl) * 1000;
      throw new RateLimitError(`whatsapp rate limit exceeded; retry in ${wait}ms`, wait);
    }
  }
}

export class RateLimitError extends Error {
  constructor(
    message: string,
    public readonly retryAfterMs: number,
  ) {
    super(message);
    this.name = 'RateLimitError';
  }
}

function maskPhone(phone: string): string {
  return phone.length > 4 ? `${phone.slice(0, 4)}***${phone.slice(-2)}` : '***';
}
