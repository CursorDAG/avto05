import { describe, expect, it } from 'vitest';

import {
  AuthRateLimiterService,
  type AuthLimitEnv,
} from '../../src/modules/auth/auth-rate-limiter.service.js';

const ENV: AuthLimitEnv = {
  AUTH_REGISTER_LIMIT: 5,
  AUTH_LOGIN_LIMIT: 5,
  AUTH_FORGOT_LIMIT: 5,
  AUTH_RESEND_LIMIT: 5,
  AUTH_EMAIL_CHANGE_LIMIT: 5,
  AUTH_AVATAR_UPLOAD_LIMIT: 30,
  AUTH_PHONE_VERIFY_LIMIT: 20,
  AVATAR_PRESIGN_PER_HOUR: 10,
};

interface FakeRedis {
  eval: (...args: unknown[]) => Promise<[number, number]>;
}

function makeRedis(seq: Array<[number, number]>): FakeRedis {
  let i = 0;
  return {
    async eval() {
      const next = seq[i] ?? [0, 0];
      i += 1;
      return next;
    },
  };
}

function makeService(redis: FakeRedis, env: AuthLimitEnv = ENV): AuthRateLimiterService {
  return new AuthRateLimiterService(redis as never, env);
}

describe('AuthRateLimiterService', () => {
  it('пропускает в пределах лимита', async () => {
    // 1) IP counter → 1; 2) Email counter → 1
    const svc = makeService(makeRedis([[1, 3_600_000], [1, 86_400_000]]));
    await expect(svc.assert('register', '1.2.3.4', 'a@b.ru')).resolves.toBeUndefined();
  });

  it('кидает 429 при превышении лимита по IP', async () => {
    const svc = makeService(makeRedis([[6, 1_500]]));
    await expect(svc.assert('register', '1.2.3.4', 'a@b.ru')).rejects.toMatchObject({
      response: { status: 429, code: 'rate_limited' },
    });
  });

  it('кидает 429 при превышении лимита по email', async () => {
    // IP ok (=2), email — 21
    const svc = makeService(makeRedis([[2, 1_500_000], [21, 1_500]]));
    await expect(svc.assert('login', '9.9.9.9', 'spam@example.com')).rejects.toMatchObject({
      response: { status: 429 },
    });
  });

  it('пропускает мимо unknown scope', async () => {
    const svc = makeService(makeRedis([]));
    await expect(svc.assert('phantom' as never, '1', 'x@y.z')).resolves.toBeUndefined();
  });

  it('берёт IP-лимит из env, а не из константы', async () => {
    // Тот же счётчик (2), что проходит при лимите 5, но не при лимите 1.
    const svc = makeService(makeRedis([[2, 1_500]]), { ...ENV, AUTH_LOGIN_LIMIT: 1 });
    await expect(svc.assert('login', '1.2.3.4', 'a@b.ru')).rejects.toMatchObject({
      response: { status: 429, code: 'rate_limited' },
    });
  });

  it('не дёргает email-счётчик, если email пустой', async () => {
    let calls = 0;
    const redis = {
      async eval(): Promise<[number, number]> {
        calls += 1;
        return [1, 3_600_000];
      },
    };
    const svc = makeService(redis);
    await svc.assert('login', '1.1.1.1', '');
    expect(calls).toBe(1);
  });
});
