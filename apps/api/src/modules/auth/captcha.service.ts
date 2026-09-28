import { createHmac, randomBytes } from 'node:crypto';

import type { CaptchaChallengeResponse, CaptchaVerifyResponse } from '@avto05/validators';
import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { z } from 'zod';

import { BadRequest, TooManyRequests } from '../../common/exceptions/http-problem.js';
import { REDIS } from '../../common/redis/redis.module.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';

import { PIECE_SIZE, PUZZLE_HEIGHT, PUZZLE_WIDTH, renderPuzzle } from './captcha-puzzle.js';

const PREFIX = 'auth:captcha:';
const CHALLENGE_TTL_MS = 3 * 60 * 1000;
const PASS_TTL_MS = 5 * 60 * 1000;
const TOLERANCE_PX = 5;
// Человеку нужно увидеть картинку и протащить кусочек; быстрее — это скрипт.
const MIN_SOLVE_MS = 600;
const FAIL_LIMIT = 8;
const FAIL_WINDOW_MS = 15 * 60 * 1000;
const LOCK_BASE_MS = 60 * 1000;
const LOCK_MAX_MS = 15 * 60 * 1000;
const STRIKE_WINDOW_MS = 24 * 60 * 60 * 1000;
const ISSUE_LIMIT = 40;
const ISSUE_WINDOW_MS = 10 * 60 * 1000;
// Токены используются только вне production — интеграционные и e2e-тесты.
const DEV_BYPASS_TOKENS = new Set(['dev', 'dev-token']);

type Challenge = z.infer<typeof CaptchaChallengeResponse>;
type Verified = z.infer<typeof CaptchaVerifyResponse>;

// Клиент IPv6 обычно владеет целой /64 и может менять адрес внутри неё,
// поэтому счётчики ведём по префиксу, а не по полному адресу.
export function clientBucket(ip: string): string {
  const raw = (ip || '0.0.0.0').trim().toLowerCase();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(raw);
  if (mapped) return mapped[1] as string;
  if (!raw.includes(':')) return raw;
  const [head = '', tail] = raw.split('::');
  const headParts = head ? head.split(':') : [];
  const tailParts = tail ? tail.split(':') : [];
  const missing = Math.max(0, 8 - headParts.length - tailParts.length);
  const groups = [...headParts, ...Array<string>(missing).fill('0'), ...tailParts];
  return `${groups
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ''))
    .join(':')}::/64`;
}

@Injectable()
export class CaptchaService {
  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async issue(ip: string): Promise<Challenge> {
    const bucket = clientBucket(ip);
    await this.assertNotLocked(bucket);
    const issued = await this.bump(`${PREFIX}issue:${bucket}`, ISSUE_WINDOW_MS);
    if (issued.count > ISSUE_LIMIT) {
      throw this.tooMany('rate_limited', issued.ttlMs);
    }

    const puzzle = await renderPuzzle();
    const id = randomBytes(18).toString('base64url');
    await this.redis.set(
      this.challengeKey(id),
      `${puzzle.targetX}:${Date.now()}`,
      'PX',
      CHALLENGE_TTL_MS,
    );
    return {
      id,
      background: `data:image/jpeg;base64,${puzzle.background.toString('base64')}`,
      piece: `data:image/png;base64,${puzzle.piece.toString('base64')}`,
      width: PUZZLE_WIDTH,
      height: PUZZLE_HEIGHT,
      pieceWidth: PIECE_SIZE,
      expiresIn: Math.floor(CHALLENGE_TTL_MS / 1000),
    };
  }

  // Одна попытка на челлендж: запись удаляется до проверки, поэтому перебор
  // позиций требует нового челленджа на каждую догадку и упирается в лимиты.
  async verify(id: string, x: number, ip: string): Promise<Verified> {
    const bucket = clientBucket(ip);
    await this.assertNotLocked(bucket);

    const stored = await this.take(this.challengeKey(id));
    if (!stored) {
      throw BadRequest('Проверка устарела. Попробуйте ещё раз.', { code: 'captcha_expired' });
    }
    const [targetRaw, issuedRaw] = stored.split(':');
    const target = Number(targetRaw);
    const issuedAt = Number(issuedRaw);
    const tooFast = Date.now() - issuedAt < MIN_SOLVE_MS;
    if (tooFast || !Number.isFinite(target) || Math.abs(x - target) > TOLERANCE_PX) {
      const lockMs = await this.registerFailure(bucket);
      if (lockMs > 0) throw this.tooMany('captcha_locked', lockMs);
      throw BadRequest('Кусочек не совпал с вырезом. Попробуйте ещё раз.', {
        code: 'captcha_invalid',
      });
    }

    const token = randomBytes(32).toString('base64url');
    await this.redis.set(this.passKey(token), '1', 'PX', PASS_TTL_MS);
    return { token, expiresIn: Math.floor(PASS_TTL_MS / 1000) };
  }

  async assertValid(token: string): Promise<void> {
    const devLike = this.env.NODE_ENV === 'development' || this.env.NODE_ENV === 'test';
    if (devLike && DEV_BYPASS_TOKENS.has(token)) return;
    const consumed = await this.redis.del(this.passKey(token));
    if (consumed !== 1) {
      throw BadRequest('Пройдите проверку безопасности ещё раз.', { code: 'captcha_invalid' });
    }
  }

  private async registerFailure(bucket: string): Promise<number> {
    const fails = await this.bump(`${PREFIX}fail:${bucket}`, FAIL_WINDOW_MS);
    if (fails.count < FAIL_LIMIT) return 0;
    const strikes = await this.bump(`${PREFIX}strike:${bucket}`, STRIKE_WINDOW_MS);
    const lockMs = Math.min(LOCK_MAX_MS, LOCK_BASE_MS * 2 ** (strikes.count - 1));
    await this.redis
      .multi()
      .set(`${PREFIX}lock:${bucket}`, '1', 'PX', lockMs)
      .del(`${PREFIX}fail:${bucket}`)
      .exec();
    return lockMs;
  }

  private async assertNotLocked(bucket: string): Promise<void> {
    const ttlMs = await this.redis.pttl(`${PREFIX}lock:${bucket}`);
    if (ttlMs > 0) throw this.tooMany('captcha_locked', ttlMs);
  }

  private tooMany(code: 'captcha_locked' | 'rate_limited', ttlMs: number) {
    const retryAfter = Math.max(1, Math.ceil(ttlMs / 1000));
    return TooManyRequests('Слишком много попыток проверки. Подождите немного.', {
      code,
      retryAfter,
      detail: `retry-after=${retryAfter}s`,
    });
  }

  // SET NX + INCR вместо Lua: окно не продлевается на каждом инкременте
  // и работает на любой версии Redis.
  private async bump(key: string, windowMs: number): Promise<{ count: number; ttlMs: number }> {
    const res = await this.redis
      .multi()
      .set(key, '0', 'PX', windowMs, 'NX')
      .incr(key)
      .pttl(key)
      .exec();
    const count = Number(res?.[1]?.[1] ?? 0);
    const ttl = Number(res?.[2]?.[1] ?? -1);
    return { count, ttlMs: ttl > 0 ? ttl : windowMs };
  }

  // GET+DEL в MULTI атомарны: из двух параллельных проверок запись получит одна.
  private async take(key: string): Promise<string | null> {
    const res = await this.redis.multi().get(key).del(key).exec();
    const value = res?.[0]?.[1];
    return typeof value === 'string' ? value : null;
  }

  private challengeKey(id: string): string {
    return `${PREFIX}ch:${this.digest(id)}`;
  }

  private passKey(token: string): string {
    return `${PREFIX}pass:${this.digest(token)}`;
  }

  // Ключи в Redis — HMAC от токенов: дамп Redis не даёт готовых пропусков.
  private digest(value: string): string {
    return createHmac('sha256', this.env.AUTH_CAPTCHA_SECRET).update(value).digest('hex');
  }
}
