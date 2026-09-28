import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';

import { TooManyRequests } from '../../common/exceptions/http-problem.js';
import { REDIS } from '../../common/redis/redis.module.js';

const INCR_SCRIPT = `
local total = redis.call('INCR', KEYS[1])
if total == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local pttl = redis.call('PTTL', KEYS[1])
return {total, pttl}
`;

interface Limit {
  limit: number;
  windowMs: number;
}

interface ScopeConfig {
  /** На один IP-адрес. */
  ip: Limit;
  /** На один email-адрес. */
  email: Limit;
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

// Лимиты из docs/API.md:201.
const SCOPES: Record<string, ScopeConfig> = {
  register: { ip: { limit: 5, windowMs: HOUR }, email: { limit: 20, windowMs: DAY } },
  login: { ip: { limit: 5, windowMs: HOUR }, email: { limit: 20, windowMs: DAY } },
  forgot: { ip: { limit: 5, windowMs: HOUR }, email: { limit: 20, windowMs: DAY } },
  // resend — не из таблицы, но по здравому смыслу не агрессивней forgot:
  resend: { ip: { limit: 5, windowMs: HOUR }, email: { limit: 5, windowMs: DAY } },
  // A5: запросы pre-signed URL аватара (per-user через email-плейсхолдер userId).
  'avatar-upload-url': { ip: { limit: 30, windowMs: HOUR }, email: { limit: 10, windowMs: HOUR } },
  // A5: запросы смены email — на старый email + IP.
  'email-change': { ip: { limit: 5, windowMs: HOUR }, email: { limit: 5, windowMs: DAY } },
  // A8: phone-verify start/resend. Лимиты на пару (phone, IP). Хотя email-поле
  // тут передаём как phoneHash — семантика та же, второй счётчик считает по
  // identity, первый по IP. Добавлено: 5/час phone, 20/час IP, 10/день phone.
  'phone-verify': { ip: { limit: 20, windowMs: HOUR }, email: { limit: 5, windowMs: HOUR } },
  'phone-verify-day': { ip: { limit: 100, windowMs: DAY }, email: { limit: 10, windowMs: DAY } },
};

export type AuthRateScope = keyof typeof SCOPES;

@Injectable()
export class AuthRateLimiterService {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async assert(scope: AuthRateScope, ip: string, email: string): Promise<void> {
    const cfg = SCOPES[scope];
    if (!cfg) return;

    const normalisedEmail = email.trim().toLowerCase();
    const normalisedIp = ip || '0.0.0.0';

    await this.checkAndBump(`auth:rl:${scope}:ip:${normalisedIp}`, cfg.ip, 'ip');
    if (normalisedEmail) {
      await this.checkAndBump(`auth:rl:${scope}:email:${normalisedEmail}`, cfg.email, 'email');
    }
  }

  // Сбрасываем счётчики на успешном результате (например, после успешного login)
  // — стандартная защита от бруте-форс: успешная аутентификация = identity
  // подтверждена, счётчик попыток обнуляется.
  async reset(scope: AuthRateScope, ip: string, email: string): Promise<void> {
    const normalisedEmail = email.trim().toLowerCase();
    const normalisedIp = ip || '0.0.0.0';
    await this.redis.del(`auth:rl:${scope}:ip:${normalisedIp}`);
    if (normalisedEmail) {
      await this.redis.del(`auth:rl:${scope}:email:${normalisedEmail}`);
    }
  }

  private async checkAndBump(key: string, cfg: Limit, kind: 'ip' | 'email'): Promise<void> {
    const result = (await this.redis.eval(INCR_SCRIPT, 1, key, cfg.windowMs)) as [number, number];
    const total = Number(result[0]);
    const pttl = Number(result[1]);
    if (total > cfg.limit) {
      const retryAfterSeconds = Math.max(1, Math.ceil((pttl > 0 ? pttl : cfg.windowMs) / 1000));
      throw TooManyRequests('Слишком много попыток, попробуйте позже.', {
        code: 'rate_limited',
        detail: `Ключ: ${kind}, retry-after=${retryAfterSeconds}s`,
      });
    }
  }
}
