import { describe, expect, it } from 'vitest';

import type { AppEnv } from '../../src/config/env.js';
import {
  REFRESH_COOKIE_NAME,
  isWebClient,
  refreshCookieOptions,
} from '../../src/modules/auth/cookie.js';

const baseEnv: AppEnv = {
  NODE_ENV: 'development',
  LOG_LEVEL: 'info',
  PORT: 4000,
  HOST: '0.0.0.0',
  DATABASE_URL: 'postgresql://x',
  REDIS_URL: 'redis://x',
  JWT_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
  JWT_ACCESS_TTL: '15m',
  JWT_REFRESH_TTL: '30d',
  SMTP_HOST: 'localhost',
  SMTP_PORT: 1025,
  SMTP_SECURE: false,
  SMTP_FROM: 'Avto05 <avto05@3k.su>',
  UNISENDER_GO_API_KEY: '',
  UNISENDER_GO_API_URL: 'https://go1.unisender.ru/ru/transactional/api/v1',
  AUTH_CAPTCHA_SECRET: 'test-auth-captcha-secret-012345678901234567890',
  BILLING_ENABLED: false,
  GREEN_API_HOST: 'http://localhost:3030',
  GREEN_API_INSTANCE_ID: 'mock',
  GREEN_API_TOKEN: 'mock',
  GREEN_API_BACKUP_INSTANCE_ID: '',
  GREEN_API_BACKUP_TOKEN: '',
  NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
  WEB_ORIGINS: ['http://localhost:3000', 'https://avto05.ru'],
  THROTTLE_TRUST_PROXY: false,
  WORKER_INLINE: true,
} as AppEnv;

describe('refreshCookieOptions', () => {
  it('развёртывает 30d в секунды и держит lax/httpOnly', () => {
    const opts = refreshCookieOptions(baseEnv);
    expect(opts.maxAge).toBe(30 * 24 * 60 * 60);
    expect(opts.sameSite).toBe('lax');
    expect(opts.httpOnly).toBe(true);
    expect(opts.path).toBe('/');
    expect(opts.secure).toBe(false);
  });

  it('secure=true в production', () => {
    const opts = refreshCookieOptions({ ...baseEnv, NODE_ENV: 'production' });
    expect(opts.secure).toBe(true);
  });

  it('имя cookie стабильно', () => {
    expect(REFRESH_COOKIE_NAME).toBe('avto05_rt');
  });
});

describe('isWebClient', () => {
  const allowed = ['http://localhost:3000', 'https://avto05.ru'];
  function req(headers: Record<string, string>) {
    return { headers } as unknown as Parameters<typeof isWebClient>[0];
  }

  it('true для x-client: web', () => {
    expect(isWebClient(req({ 'x-client': 'web' }), allowed)).toBe(true);
  });

  it('false для x-client: mobile', () => {
    expect(isWebClient(req({ 'x-client': 'mobile' }), allowed)).toBe(false);
  });

  it('true для Origin из whitelist (приоритет над Sec-Fetch-Site)', () => {
    expect(isWebClient(req({ origin: 'http://localhost:3000' }), allowed)).toBe(true);
    expect(isWebClient(req({ origin: 'https://AVTO05.ru/' }), allowed)).toBe(true);
  });

  it('false если Origin задан, но не в whitelist (не падает на Sec-Fetch-Site)', () => {
    expect(
      isWebClient(req({ origin: 'https://attacker.example', 'sec-fetch-site': 'same-site' }), allowed),
    ).toBe(false);
  });

  it('Sec-Fetch-Site как backup только при отсутствии Origin', () => {
    expect(isWebClient(req({ 'sec-fetch-site': 'same-origin' }), allowed)).toBe(true);
    expect(isWebClient(req({ 'sec-fetch-site': 'none' }), allowed)).toBe(false);
  });

  it('false без подсказок', () => {
    expect(isWebClient(req({}), allowed)).toBe(false);
  });
});
