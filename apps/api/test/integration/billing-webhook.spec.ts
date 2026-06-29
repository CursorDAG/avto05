import { createHmac, randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { http } from './lib/http.js';
import { createTestApp, shouldSkipIntegration, type TestApp } from './lib/test-app.js';

const skipReason = await shouldSkipIntegration();

const WEBHOOK_SECRET = process.env.YOOKASSA_WEBHOOK_SECRET ?? '';

function uniqueEmail(): string {
  return `track-j-${randomUUID()}@example.com`;
}

describe.skipIf(skipReason)(
  `billing webhook flow ${skipReason ? `(SKIP: ${skipReason})` : ''}`,
  () => {
    let ctx: TestApp;

    beforeAll(async () => {
      ctx = await createTestApp();
    });

    afterAll(async () => {
      await ctx.close();
    });

    beforeEach(async () => {
      // Не используем ctx.resetDb() — он референсит таблицу `EmailEvent`,
      // которой нет в текущих миграциях (несинхрон trec-A; падает с
      // P42P01 'relation "EmailEvent" does not exist'). Пока этот блокер
      // не закрыт, чистим только нужные таблицы напрямую и используем
      // уникальные email'ы для каждого теста.
      await ctx.prisma.$executeRawUnsafe(
        'TRUNCATE TABLE "PaymentEvent", "Order", "Tariff" RESTART IDENTITY CASCADE;',
      );
      await ctx.resetRedis();
    });

    it('AppModule поднимается с BillingModule', async () => {
      // Контракт: GET /billing/tariffs публичен и возвращает {items:[]}.
      const r = await http<{ items: unknown[] }>(ctx.fastify, 'GET', '/v1/billing/tariffs');
      expect(r.status).toBe(200);
      expect(Array.isArray(r.body.items)).toBe(true);
    });

    it('webhook: невалидная подпись → 401, Order не меняется', async () => {
      const user = await ctx.prisma.user.create({
        data: {
          email: uniqueEmail(),
          name: 'Pay One',
          passwordHash: 'argon2$dummy',
          status: 'ACTIVE',
        },
      });
      const tariff = await ctx.prisma.tariff.create({
        data: {
          code: 'TOP_7D',
          name: 'TOP на 7 дней',
          priceRub: 19900,
          durationDays: 7,
          features: { kind: 'TOP', promotionDays: 7 },
        },
      });
      const order = await ctx.prisma.order.create({
        data: {
          userId: user.id,
          tariffId: tariff.id,
          amountRub: tariff.priceRub,
          status: 'PENDING',
          provider: 'YOOKASSA',
          providerId: 'pay_test_bad',
        },
      });

      const payload = {
        type: 'notification',
        event: 'payment.succeeded',
        object: { id: 'pay_test_bad', status: 'succeeded', metadata: { orderId: order.id } },
      };
      const r = await http(ctx.fastify, 'POST', '/v1/billing/webhook/yookassa', {
        body: payload,
        headers: { 'x-yookassa-signature': 'deadbeef' },
      });
      expect(r.status).toBe(401);

      const fresh = await ctx.prisma.order.findUnique({ where: { id: order.id } });
      expect(fresh?.status).toBe('PENDING');
    });

    it('webhook: валидная подпись + succeeded → Order=PAID, PaymentEvent создан, повтор → duplicate', async () => {
      const user = await ctx.prisma.user.create({
        data: {
          email: uniqueEmail(),
          name: 'Pay Two',
          passwordHash: 'argon2$dummy',
          status: 'ACTIVE',
        },
      });
      const tariff = await ctx.prisma.tariff.create({
        data: {
          code: 'TOP_7D',
          name: 'TOP на 7 дней',
          priceRub: 19900,
          durationDays: 7,
          features: { kind: 'TOP', promotionDays: 7 },
        },
      });
      const order = await ctx.prisma.order.create({
        data: {
          userId: user.id,
          tariffId: tariff.id,
          amountRub: tariff.priceRub,
          status: 'PENDING',
          provider: 'YOOKASSA',
          providerId: 'pay_test_ok',
        },
      });

      const payload = {
        type: 'notification',
        event: 'payment.succeeded',
        object: {
          id: 'pay_test_ok',
          status: 'succeeded',
          metadata: { orderId: order.id },
        },
      };
      const rawBody = JSON.stringify(payload);
      const signature = createHmac('sha256', WEBHOOK_SECRET).update(rawBody).digest('hex');

      const first = await http<{ status: string }>(
        ctx.fastify,
        'POST',
        '/v1/billing/webhook/yookassa',
        {
          body: payload,
          headers: { 'x-yookassa-signature': signature },
        },
      );
      expect(first.status).toBe(200);
      expect(first.body.status).toBe('PAID');

      const fresh = await ctx.prisma.order.findUnique({ where: { id: order.id } });
      expect(fresh?.status).toBe('PAID');
      expect(fresh?.paidAt).toBeInstanceOf(Date);

      const events = await ctx.prisma.paymentEvent.findMany({ where: { orderId: order.id } });
      expect(events).toHaveLength(1);
      expect(events[0]!.signatureValid).toBe(true);

      // Идемпотентность: повторный webhook с тем же payload → duplicate, без изменений.
      const second = await http<{ status: string }>(
        ctx.fastify,
        'POST',
        '/v1/billing/webhook/yookassa',
        {
          body: payload,
          headers: { 'x-yookassa-signature': signature },
        },
      );
      expect(second.status).toBe(200);
      expect(second.body.status).toBe('duplicate');

      const eventsAfter = await ctx.prisma.paymentEvent.findMany({ where: { orderId: order.id } });
      expect(eventsAfter).toHaveLength(1);
    });
  },
);
