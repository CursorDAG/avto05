import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';

import { BadRequest } from '../../common/exceptions/http-problem.js';
import { REDIS } from '../../common/redis/redis.module.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';

const CACHE_PREFIX = 'auth:captcha:';
const CACHE_TTL_SECONDS = 10;
const VALIDATE_URL = 'https://smartcaptcha.yandexcloud.net/validate';

interface YandexCaptchaResponse {
  status: 'ok' | 'failed';
  message?: string;
  host?: string;
}

@Injectable()
export class CaptchaService {
  private readonly logger = new Logger(CaptchaService.name);

  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async assertValid(token: string, ip: string): Promise<void> {
    if (!this.env.YANDEX_CAPTCHA_SECRET) {
      if (this.env.NODE_ENV === 'production') {
        throw new Error('captcha secret missing in production');
      }
      this.logger.warn('captcha_skipped_dev: YANDEX_CAPTCHA_SECRET is empty');
      return;
    }

    const cacheKey = `${CACHE_PREFIX}${token}`;
    const cached = await this.redis.get(cacheKey);
    if (cached === 'ok') return;
    if (cached === 'fail') {
      throw BadRequest('Captcha validation failed.', { code: 'captcha_invalid' });
    }

    const params = new URLSearchParams({
      secret: this.env.YANDEX_CAPTCHA_SECRET,
      token,
      ip,
    });

    let result: YandexCaptchaResponse;
    try {
      const res = await fetch(`${VALIDATE_URL}?${params.toString()}`, { method: 'GET' });
      result = (await res.json()) as YandexCaptchaResponse;
    } catch (err) {
      this.logger.error(`captcha network error: ${(err as Error).message}`);
      throw BadRequest('Captcha service unreachable.', { code: 'captcha_unreachable' });
    }

    if (result.status === 'ok') {
      await this.redis.set(cacheKey, 'ok', 'EX', CACHE_TTL_SECONDS);
      return;
    }
    await this.redis.set(cacheKey, 'fail', 'EX', CACHE_TTL_SECONDS);
    throw BadRequest('Captcha validation failed.', {
      code: 'captcha_invalid',
      detail: result.message,
    });
  }
}
