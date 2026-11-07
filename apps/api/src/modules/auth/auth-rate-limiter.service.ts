import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';

import { TooManyRequests } from '../../common/exceptions/http-problem.js';
import { REDIS } from '../../common/redis/redis.module.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';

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

// Сервису нужен только срез env с лимитами: так юнит-тесты обходятся без
// валидации всего окружения приложения.
export type AuthLimitEnv = Pick<
  AppEnv,
  | 'AUTH_REGISTER_LIMIT'
  | 'AUTH_LOGIN_LIMIT'
  | 'AUTH_FORGOT_LIMIT'
  | 'AUTH_RESEND_LIMIT'
  | 'AUTH_EMAIL_CHANGE_LIMIT'
  | 'AUTH_AVATAR_UPLOAD_LIMIT'
  | 'AUTH_PHONE_VERIFY_LIMIT'
  | 'AUTH_MFA_LIMIT'
  | 'AVATAR_PRESIGN_PER_HOUR'
>;

// Лимиты из docs/API.md → «Rate limits». IP-пороги берутся из env (блок
// [throttle] в config/env.ts): в development они мягче, иначе e2e и ручные
// прогоны упираются в 5/час на register/login. Email-счётчики фиксированы —
// e2e каждый раз регистрирует новый адрес, а identity-лимиты защищают от
// перебора по конкретной почте.
const SCOPES = {
  register: (env: AuthLimitEnv): ScopeConfig => ({
    ip: { limit: env.AUTH_REGISTER_LIMIT, windowMs: HOUR },
    email: { limit: 20, windowMs: DAY },
  }),
  login: (env: AuthLimitEnv): ScopeConfig => ({
    ip: { limit: env.AUTH_LOGIN_LIMIT, windowMs: HOUR },
    email: { limit: 20, windowMs: DAY },
  }),
  forgot: (env: AuthLimitEnv): ScopeConfig => ({
    ip: { limit: env.AUTH_FORGOT_LIMIT, windowMs: HOUR },
    email: { limit: 20, windowMs: DAY },
  }),
  // resend — не из таблицы, но по здравому смыслу не агрессивней forgot:
  resend: (env: AuthLimitEnv): ScopeConfig => ({
    ip: { limit: env.AUTH_RESEND_LIMIT, windowMs: HOUR },
    email: { limit: 5, windowMs: DAY },
  }),
  // A5: запросы pre-signed URL аватара (per-user через email-плейсхолдер userId).
  'avatar-upload-url': (env: AuthLimitEnv): ScopeConfig => ({
    ip: { limit: env.AUTH_AVATAR_UPLOAD_LIMIT, windowMs: HOUR },
    email: { limit: env.AVATAR_PRESIGN_PER_HOUR, windowMs: HOUR },
  }),
  // A5: запросы смены email — на старый email + IP.
  'email-change': (env: AuthLimitEnv): ScopeConfig => ({
    ip: { limit: env.AUTH_EMAIL_CHANGE_LIMIT, windowMs: HOUR },
    email: { limit: 5, windowMs: DAY },
  }),
  // A8: phone-verify start/resend. Лимиты на пару (phone, IP). Хотя email-поле
  // тут передаём как phoneHash — семантика та же, второй счётчик считает по
  // identity, первый по IP. 5/час phone, 20/час IP, 10/день phone.
  'phone-verify': (env: AuthLimitEnv): ScopeConfig => ({
    ip: { limit: env.AUTH_PHONE_VERIFY_LIMIT, windowMs: HOUR },
    email: { limit: 5, windowMs: HOUR },
  }),
  'phone-verify-day': (): ScopeConfig => ({
    ip: { limit: 100, windowMs: DAY },
    email: { limit: 10, windowMs: DAY },
  }),
  // MFA: попытки ввода TOTP/резервного кода. Окно короткое (5 минут), чтобы
  // перебор 6 цифр был невыгоден, но легитимная настройка не упиралась в лимит.
  mfa: (env: AuthLimitEnv): ScopeConfig => ({
    ip: { limit: env.AUTH_MFA_LIMIT, windowMs: 5 * 60 * 1000 },
    email: { limit: 10, windowMs: 5 * 60 * 1000 },
  }),
} as const;

export type AuthRateScope = keyof typeof SCOPES;

@Injectable()
export class AuthRateLimiterService {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(ENV) private readonly env: AuthLimitEnv,
  ) {}

  async assert(scope: AuthRateScope, ip: string, email: string): Promise<void> {
    // Неизвестный scope (старый ключ из кода/тестов) — no-op, а не 500.
    const scopeConfig = (SCOPES as Record<string, (env: AuthLimitEnv) => ScopeConfig>)[scope];
    if (!scopeConfig) return;
    const cfg = scopeConfig(this.env);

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
