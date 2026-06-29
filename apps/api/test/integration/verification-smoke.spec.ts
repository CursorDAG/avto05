import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { RequireVerifiedPhoneGuard } from '../../src/common/auth/require-verified-phone.guard.js';

import { registerAndVerify } from './lib/helpers.js';
import { bearer, http } from './lib/http.js';
import { createTestApp, shouldSkipIntegration, type TestApp } from './lib/test-app.js';

const skipReason = await shouldSkipIntegration();

const TEST_PHONE = '+79280000077';

describe.skipIf(skipReason)(
  `verification-smoke ${skipReason ? `(SKIP: ${skipReason})` : ''}`,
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
      ctx.greenApiSpy.calls.length = 0;
      ctx.greenApiSpy.failNext = false;
    });

    it('start → mock-вызов с правильным форматом, confirm → 200, RequireVerifiedPhoneGuard пропускает юзера', async () => {
      const user = await registerAndVerify(ctx);

      // 1. POST /verification/phone/start → 200, GreenApi mock получил вызов
      const start = await http<{
        requestId: string;
        channel: 'WHATSAPP' | 'EMAIL';
        maskedTarget: string;
      }>(ctx.fastify, 'POST', '/v1/verification/phone/start', {
        headers: bearer(user.accessToken),
        body: { phone: TEST_PHONE },
      });
      expect(start.status, JSON.stringify(start.body)).toBe(200);
      expect(start.body.channel).toBe('WHATSAPP');
      expect(start.body.maskedTarget).toContain('***');

      // mock-вызов GreenApi
      expect(ctx.greenApiSpy.calls).toHaveLength(1);
      const call = ctx.greenApiSpy.calls[0]!;
      expect(call.phone).toBe(TEST_PHONE);
      expect(call.message).toMatch(/Avto05\.ru/);

      // 2. Извлекаем 6-значный код из текста сообщения
      const code = /(\d{6})/.exec(call.message)![1]!;

      // 3. До confirm — guard НЕ пропускает
      const guard = ctx.app.get(RequireVerifiedPhoneGuard);
      await expect(
        guard.canActivate({
          switchToHttp: () => ({ getRequest: () => ({ user: { id: user.userId } }) }),
        } as never),
      ).rejects.toThrow();

      // 4. POST /verification/phone/confirm → 200
      const confirm = await http<{ verifiedPhoneId: string; phone: string }>(
        ctx.fastify,
        'POST',
        '/v1/verification/phone/confirm',
        {
          headers: bearer(user.accessToken),
          body: { requestId: start.body.requestId, code },
        },
      );
      expect(confirm.status, JSON.stringify(confirm.body)).toBe(200);
      expect(confirm.body.phone).toBe(TEST_PHONE);

      // 5. БД: VerifiedPhone существует
      const vp = await ctx.prisma.verifiedPhone.findUnique({
        where: { userId_phone: { userId: user.userId, phone: TEST_PHONE } },
      });
      expect(vp).not.toBeNull();

      // 6. Guard теперь пропускает
      const ok = await guard.canActivate({
        switchToHttp: () => ({ getRequest: () => ({ user: { id: user.userId } }) }),
      } as never);
      expect(ok).toBe(true);
    });

    it('confirm с неверным кодом → 400, attemptsLeft уменьшается', async () => {
      const user = await registerAndVerify(ctx);
      const start = await http<{ requestId: string }>(
        ctx.fastify,
        'POST',
        '/v1/verification/phone/start',
        { headers: bearer(user.accessToken), body: { phone: TEST_PHONE } },
      );
      const requestId = start.body.requestId;

      const wrong = await http(ctx.fastify, 'POST', '/v1/verification/phone/confirm', {
        headers: bearer(user.accessToken),
        body: { requestId, code: '000000' },
      });
      expect(wrong.status).toBe(400);

      const otp = await ctx.prisma.otpAttempt.findUnique({ where: { id: requestId } });
      expect(otp!.attemptsLeft).toBe(ctx.env.PHONE_OTP_MAX_ATTEMPTS - 1);
    });

    it('GreenApi падает → email-fallback (если email подтверждён) выдаёт OTP письмом', async () => {
      const user = await registerAndVerify(ctx);
      ctx.greenApiSpy.failNext = true;

      const start = await http<{ channel: 'WHATSAPP' | 'EMAIL' }>(
        ctx.fastify,
        'POST',
        '/v1/verification/phone/start',
        { headers: bearer(user.accessToken), body: { phone: TEST_PHONE } },
      );
      expect(start.status).toBe(200);
      expect(start.body.channel).toBe('EMAIL');

      const otpMail = await ctx.mailbox.waitForMail(user.email, 'verification-otp');
      expect(otpMail).toBeDefined();
      expect(/(\d{6})/.exec(`${otpMail!.html}\n${otpMail!.text}`)).not.toBeNull();
    });
  },
);
