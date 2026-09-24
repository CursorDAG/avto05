import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { TEST_CAPTCHA, TEST_PASSWORD, registerAndVerify, uniqueEmail } from './lib/helpers.js';
import { http } from './lib/http.js';
import { createTestApp, shouldSkipIntegration, type TestApp } from './lib/test-app.js';

const skipReason = await shouldSkipIntegration();

describe.skipIf(skipReason)(
  `register-full-cycle ${skipReason ? `(SKIP: ${skipReason})` : ''}`,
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

    it('full cycle: register → email verify → login → refresh rotation → reuse-detected revokes chain', async () => {
      const email = uniqueEmail();

      // 1. POST /auth/register → 201
      const reg = await http<{ userId: string; emailVerificationRequired: true }>(
        ctx.fastify,
        'POST',
        '/v1/auth/register',
        { body: { email, password: TEST_PASSWORD, name: 'Test', captchaToken: TEST_CAPTCHA } },
      );
      expect(reg.status).toBe(201);
      expect(reg.body.userId).toMatch(/.+/);

      // 2. Письмо verify-email в мейлбоксе → достаём токен
      const mail = await ctx.mailbox.waitForMail(email, 'email-verification');
      expect(mail).toBeDefined();
      expect(mail!.subject).toMatch(/.+/);
      const verifyToken = ctx.mailbox.extractToken(mail!);

      // 3. POST /auth/email/verify → 200
      const verify = await http(ctx.fastify, 'POST', '/v1/auth/email/verify', {
        body: { token: verifyToken },
      });
      expect(verify.status).toBe(200);

      // 4. POST /auth/login → 200, пара токенов
      const login = await http<{ accessToken: string; refreshToken: string }>(
        ctx.fastify,
        'POST',
        '/v1/auth/login',
        { body: { email, password: TEST_PASSWORD, captchaToken: TEST_CAPTCHA } },
      );
      expect(login.status).toBe(200);
      const oldRefresh = login.body.refreshToken;
      expect(oldRefresh).toMatch(/.+/);

      // 5. POST /auth/refresh со старым refresh → 200, новая пара (rotation)
      const rot1 = await http<{ accessToken: string; refreshToken: string }>(
        ctx.fastify,
        'POST',
        '/v1/auth/refresh',
        { body: { refreshToken: oldRefresh } },
      );
      expect(rot1.status).toBe(200);
      const newRefresh = rot1.body.refreshToken;
      expect(newRefresh).not.toBe(oldRefresh);

      // 6. Повторный refresh со СТАРЫМ refresh → 401 (reuse-detection)
      const reuse = await http(ctx.fastify, 'POST', '/v1/auth/refresh', {
        body: { refreshToken: oldRefresh },
      });
      expect(reuse.status).toBe(401);

      // 7. После reuse-detection — НОВЫЙ refresh из ротации тоже должен быть невалиден
      // (вся chain revoked в БД).
      const newAlsoDead = await http(ctx.fastify, 'POST', '/v1/auth/refresh', {
        body: { refreshToken: newRefresh },
      });
      expect(newAlsoDead.status).toBe(401);

      // Проверяем БД-инвариант: все RT юзера revoked
      const userId = reg.body.userId;
      const live = await ctx.prisma.refreshToken.count({
        where: { userId, revokedAt: null },
      });
      expect(live).toBe(0);
    });

    it('verify с невалидным токеном → 400 token_invalid', async () => {
      await registerAndVerify(ctx); // первый юзер — на месте
      const res = await http<{ code?: string }>(ctx.fastify, 'POST', '/v1/auth/email/verify', {
        body: { token: 'not-a-real-token-xxxxxxxx' },
      });
      expect(res.status).toBe(400);
    });

    it('register дважды на тот же email → нейтральный 201 без email-enumeration', async () => {
      const email = uniqueEmail();
      const first = await http(ctx.fastify, 'POST', '/v1/auth/register', {
        body: { email, password: TEST_PASSWORD, captchaToken: TEST_CAPTCHA },
      });
      expect(first.status).toBe(201);
      const second = await http(ctx.fastify, 'POST', '/v1/auth/register', {
        body: { email, password: TEST_PASSWORD, captchaToken: TEST_CAPTCHA },
      });
      expect(second.status).toBe(201);
      expect(second.body).toMatchObject({ emailVerificationRequired: true });
      expect(second.body.userId).not.toBe(first.body.userId);
    });
  },
);
