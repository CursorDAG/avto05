import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { TEST_CAPTCHA, TEST_PASSWORD, registerAndVerify, uniqueEmail } from './lib/helpers.js';
import { bearer, http } from './lib/http.js';
import { createTestApp, shouldSkipIntegration, type TestApp } from './lib/test-app.js';

const skipReason = await shouldSkipIntegration();

describe.skipIf(skipReason)(
  `email-change ${skipReason ? `(SKIP: ${skipReason})` : ''}`,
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

    it('full cycle: change → confirm → email обновлён, старые refresh инвалидны, notice на старый email', async () => {
      const user = await registerAndVerify(ctx);
      const newEmail = uniqueEmail('new');

      // 1. POST /me/email/change → 200
      const change = await http(ctx.fastify, 'POST', '/v1/me/email/change', {
        headers: bearer(user.accessToken),
        body: { newEmail, currentPassword: TEST_PASSWORD },
      });
      expect(change.status, JSON.stringify(change.body)).toBe(200);

      // 2. Письмо на newEmail с confirm-токеном
      const confirmMail = await ctx.mailbox.waitForMail(newEmail, 'email-change-confirm');
      expect(confirmMail).toBeDefined();
      const confirmToken = ctx.mailbox.extractToken(confirmMail!);

      // 3. POST /me/email/confirm → 200
      const confirm = await http(ctx.fastify, 'POST', '/v1/me/email/confirm', {
        headers: bearer(user.accessToken),
        body: { token: confirmToken },
      });
      expect(confirm.status, JSON.stringify(confirm.body)).toBe(200);

      // 4. БД: User.email обновлён, emailVerifiedAt не null
      const updated = await ctx.prisma.user.findUnique({ where: { id: user.userId } });
      expect(updated!.email).toBe(newEmail);
      expect(updated!.emailVerifiedAt).toBeInstanceOf(Date);

      // 5. Старые refresh → 401
      const oldRefresh = await http(ctx.fastify, 'POST', '/v1/auth/refresh', {
        body: { refreshToken: user.refreshToken },
      });
      expect(oldRefresh.status).toBe(401);

      // 6. Уведомление на СТАРЫЙ email (анти-takeover)
      const notice = await ctx.mailbox.waitForMail(user.email, 'email-change-notice');
      expect(notice).toBeDefined();

      // 7. Login с новым email + старый пароль → 200
      const loginNew = await http<{ accessToken: string }>(
        ctx.fastify,
        'POST',
        '/v1/auth/login',
        {
          body: { email: newEmail, password: TEST_PASSWORD, captchaToken: TEST_CAPTCHA },
        },
      );
      expect(loginNew.status).toBe(200);
      expect(loginNew.body.accessToken).toMatch(/.+/);
    });

    it('change с неверным паролем → 401', async () => {
      const user = await registerAndVerify(ctx);
      const res = await http(ctx.fastify, 'POST', '/v1/me/email/change', {
        headers: bearer(user.accessToken),
        body: { newEmail: uniqueEmail('new2'), currentPassword: 'WrongPwd-77' },
      });
      expect(res.status).toBe(401);
    });

    it('confirm чужим токеном → 401 token_mismatch', async () => {
      const userA = await registerAndVerify(ctx);
      const userB = await registerAndVerify(ctx);
      const newEmail = uniqueEmail('forA');

      // userA инициирует смену
      await http(ctx.fastify, 'POST', '/v1/me/email/change', {
        headers: bearer(userA.accessToken),
        body: { newEmail, currentPassword: TEST_PASSWORD },
      });
      const mail = await ctx.mailbox.waitForMail(newEmail, 'email-change-confirm');
      const token = ctx.mailbox.extractToken(mail!);

      // userB пытается использовать токен userA
      const res = await http(ctx.fastify, 'POST', '/v1/me/email/confirm', {
        headers: bearer(userB.accessToken),
        body: { token },
      });
      expect(res.status).toBe(401);
    });
  },
);
