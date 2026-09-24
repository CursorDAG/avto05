import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';

import { BadRequest } from '../../common/exceptions/http-problem.js';
import { REDIS } from '../../common/redis/redis.module.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';

const CAPTCHA_TTL_SECONDS = 10 * 60;
const CAPTCHA_TOLERANCE = 1;
const CAPTCHA_PREFIX = 'auth:captcha:';

export interface CaptchaChallenge {
  token: string;
  target: number;
  expiresAt: number;
}

@Injectable()
export class CaptchaService {
  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async issue(): Promise<CaptchaChallenge> {
    const target = randomInt(2, 100);
    const expiresAt = Date.now() + CAPTCHA_TTL_SECONDS * 1000;
    const payload = `${randomBytes(16).toString('hex')}.${expiresAt}.${target}`;
    const token = `${payload}.${this.sign(payload)}`;
    await this.redis.set(this.storageKey(token), '1', 'EX', CAPTCHA_TTL_SECONDS);
    return { token, target, expiresAt };
  }

  async assertValid(token: string, value: number, _ip: string): Promise<void> {
    if (
      this.env.NODE_ENV !== 'production' &&
      (token === 'dev' || token === 'dev-token' || token === 'mobile-skip')
    ) {
      return;
    }

    const parsed = this.parse(token);
    if (!parsed || !Number.isInteger(value) || Math.abs(value - parsed.target) > CAPTCHA_TOLERANCE) {
      throw BadRequest('Пройдите проверку безопасности.', { code: 'captcha_invalid' });
    }

    const consumed = await this.redis.del(this.storageKey(token));
    if (consumed !== 1) {
      throw BadRequest('Проверка безопасности устарела. Повторите попытку.', {
        code: 'captcha_expired',
      });
    }
  }

  private parse(token: string): { target: number; expiresAt: number } | null {
    try {
      const [nonce, expiresAtText, targetText, signature] = token.split('.');
      if (
        !nonce ||
        !expiresAtText ||
        !targetText ||
        !signature ||
        !/^[a-f0-9]{32}$/.test(nonce) ||
        !/^[a-f0-9]{64}$/.test(signature)
      ) {
        return null;
      }
      const expiresAt = Number(expiresAtText);
      const target = Number(targetText);
      if (
        !Number.isSafeInteger(expiresAt) ||
        expiresAt <= Date.now() ||
        !Number.isInteger(target) ||
        target < 2 ||
        target > 99
      ) {
        return null;
      }
      const expected = Buffer.from(this.sign(`${nonce}.${expiresAt}.${target}`), 'hex');
      const actual = Buffer.from(signature, 'hex');
      if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
      return { target, expiresAt };
    } catch {
      return null;
    }
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.env.AUTH_CAPTCHA_SECRET).update(payload).digest('hex');
  }

  private storageKey(token: string): string {
    return `${CAPTCHA_PREFIX}${createHash('sha256').update(token).digest('hex')}`;
  }
}
