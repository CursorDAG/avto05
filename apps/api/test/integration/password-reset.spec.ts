import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { TEST_CAPTCHA, TEST_PASSWORD, registerAndVerify } from './lib/helpers.js';
import { http } from './lib/http.js';
import { createTestApp, shouldSkipIntegration, type TestApp } from './lib/test-app.js';

const skipReason = await shouldSkipIntegration();

describe.skipIf(skipReason)(
  `password-reset ${skipReason ? `(SKIP: ${skipReason})` : ''}`,
  () => {
    let ctx: TestApp;

    beforeAll(async () => {
      ctx = await createTestApp();
    });

    afterAll(async () => {
      await ctx.close();
    });

    beforeEach(async () => {
      await ctx.resetDb();
      await ctx.resetRedis();
      ctx.mailbox.reset();
    });

    it('forgot → reset → старые токены инвалидированы → новый пароль работает', async () => {
      const user = await registerAndVerify(ctx);
      const newPassword = 'NewStrongP@ss-2';

      // 1. POST /password/forgot → 200, письмо
      const forgot = await http(ctx.fastify, 'POST', '/v1/auth/password/forgot', {
        body: { email: user.email, captchaToken: TEST_CAPTCHA },
      });
      expect(forgot.status).toBe(200);

      const resetMail = await ctx.mailbox.waitForMail(user.email, 'password-reset');
      expect(resetMail).toBeDefined();
      const resetToken = ctx.mailbox.extractToken(resetMail!);

      // 2. POST /password/reset с token → 200
      const reset = await http(ctx.fastify, 'POST', '/v1/auth/password/reset', {
        body: { token: resetToken, newPassword },
      });
      expect(reset.status).toBe(200);

      // 3. Старый refresh после reset инвалидирован → 401
      const refreshOld = await http(ctx.fastify, 'POST', '/v1/auth/refresh', {
        body: { refreshToken: user.refreshToken },
      });
      expect(refreshOld.status).toBe(401);

      // 4. Login со старым паролем → 401
      const loginOldPwd = await http(ctx.fastify, 'POST', '/v1/auth/login', {
        body: { email: user.email, password: TEST_PASSWORD, captchaToken: TEST_CAPTCHA },
      });
      expect(loginOldPwd.status).toBe(401);

      // 5. Login с новым → 200
      const loginNew = await http<{ accessToken: string }>(
        ctx.fastify,
        'POST',
        '/v1/auth/login',
        {
          body: { email: user.email, password: newPassword, captchaToken: TEST_CAPTCHA },
        },
      );
      expect(loginNew.status).toBe(200);
      expect(loginNew.body.accessToken).toMatch(/.+/);

      // 6. Уведомление password-changed на email
      const changedNotice = await ctx.mailbox.waitForMail(user.email, 'password-changed');
      expect(changedNotice).toBeDefined();
    });

    it('reset с невалидным token → 400', async () => {
      const res = await http(ctx.fastify, 'POST', '/v1/auth/password/reset', {
        body: { token: 'wrong-token-zzzzzzzzzzzz', newPassword: 'AnotherP@ss-3' },
      });
      expect(res.status).toBe(400);
    });

    it('forgot для несуществующего email → 200 (анти-enumeration), письма нет', async () => {
      const ghost = 'ghost@nowhere.test.local';
      const res = await http(ctx.fastify, 'POST', '/v1/auth/password/forgot', {
        body: { email: ghost, captchaToken: TEST_CAPTCHA },
      });
      expect(res.status).toBe(200);
      expect(ctx.mailbox.latestTo(ghost)).toBeUndefined();
    });
  },
);
