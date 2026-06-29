import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { TEST_CAPTCHA, TEST_PASSWORD, registerAndVerify } from './lib/helpers.js';
import { http } from './lib/http.js';
import { createTestApp, shouldSkipIntegration, type TestApp } from './lib/test-app.js';

const skipReason = await shouldSkipIntegration();

describe.skipIf(skipReason)(
  `login-rate-limit ${skipReason ? `(SKIP: ${skipReason})` : ''}`,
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

    it('после 5 неудачных POST /auth/login (один IP) — следующий 429 c retry-after', async () => {
      // Создаём юзера, чтобы 401 был «invalid_credentials», а не «email not found».
      const user = await registerAndVerify(ctx);

      const wrong = 'WrongP@ssword-99';

      // Лимит login: 5 / IP / час → попытки 1..5 проходят rate-limit (401),
      // 6-я — 429 (total > 5).
      for (let i = 1; i <= 5; i += 1) {
        const res = await http(ctx.fastify, 'POST', '/v1/auth/login', {
          body: { email: user.email, password: wrong, captchaToken: TEST_CAPTCHA },
        });
        expect(res.status, `attempt ${i} expected 401`).toBe(401);
      }

      const banned = await http<{ detail?: string; title?: string }>(
        ctx.fastify,
        'POST',
        '/v1/auth/login',
        { body: { email: user.email, password: wrong, captchaToken: TEST_CAPTCHA } },
      );
      expect(banned.status).toBe(429);
      expect(banned.headers['retry-after']).toBeDefined();
      const retryAfter = Number(banned.headers['retry-after']);
      expect(retryAfter).toBeGreaterThan(0);
    });

    it('correct credentials после 429 не проходят пока не сброшен лимит', async () => {
      const user = await registerAndVerify(ctx);
      // Забить IP-счётчик неудачами
      for (let i = 1; i <= 5; i += 1) {
        await http(ctx.fastify, 'POST', '/v1/auth/login', {
          body: { email: user.email, password: 'NopeNope-99', captchaToken: TEST_CAPTCHA },
        });
      }
      const correct = await http(ctx.fastify, 'POST', '/v1/auth/login', {
        body: { email: user.email, password: TEST_PASSWORD, captchaToken: TEST_CAPTCHA },
      });
      // 6-я попытка любого исхода → 429
      expect(correct.status).toBe(429);
    });
  },
);
