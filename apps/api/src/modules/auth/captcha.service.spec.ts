import { describe, expect, it, vi } from 'vitest';

import { CaptchaService } from './captcha.service.js';

describe('CaptchaService', () => {
  function setup() {
    const store = new Map<string, string>();
    const redis = {
      set: vi.fn(async (key: string, value: string) => { store.set(key, value); return 'OK'; }),
      del: vi.fn(async (key: string) => (store.delete(key) ? 1 : 0)),
    } as never;
    const service = new CaptchaService(
      { NODE_ENV: 'test', AUTH_CAPTCHA_SECRET: 'test-auth-captcha-secret-012345678901234567890' } as never,
      redis,
    );
    return { service, redis };
  }

  it('issues a challenge and consumes it once at the target position', async () => {
    const { service } = setup();
    const challenge = await service.issue();
    await expect(service.assertValid(challenge.token, challenge.target, '127.0.0.1')).resolves.toBeUndefined();
    await expect(service.assertValid(challenge.token, challenge.target, '127.0.0.1')).rejects.toMatchObject({
      response: { code: 'captcha_expired' },
    });
  });

  it('rejects a wrong slider position', async () => {
    const { service } = setup();
    const challenge = await service.issue();
    await expect(service.assertValid(challenge.token, challenge.target + 10, '127.0.0.1')).rejects.toMatchObject({
      response: { code: 'captcha_invalid' },
    });
  });
});
