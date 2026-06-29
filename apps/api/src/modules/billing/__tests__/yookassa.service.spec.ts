import { createHmac } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { YookassaService } from '../yookassa.service.js';

function makeService(env: Partial<{ YOOKASSA_WEBHOOK_SECRET: string; YOOKASSA_SHOP_ID: string; YOOKASSA_SECRET_KEY: string; NEXT_PUBLIC_SITE_URL: string }>): YookassaService {
  const fullEnv = {
    YOOKASSA_WEBHOOK_SECRET: '',
    YOOKASSA_SHOP_ID: '',
    YOOKASSA_SECRET_KEY: '',
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
    ...env,
  } as never;
  return new YookassaService(fullEnv);
}

describe('YookassaService.validateSignature', () => {
  const secret = 'whsec_test_dev_secret';
  const service = makeService({ YOOKASSA_WEBHOOK_SECRET: secret });
  const rawBody = JSON.stringify({ type: 'notification', event: 'payment.succeeded', object: { id: 'pay_1' } });
  const correctSig = createHmac('sha256', secret).update(rawBody).digest('hex');

  it('правильная HMAC-подпись принимается', () => {
    expect(service.validateSignature(rawBody, correctSig)).toBe(true);
  });

  it('изменённый payload — отклоняется', () => {
    const tampered = rawBody + '0';
    expect(service.validateSignature(tampered, correctSig)).toBe(false);
  });

  it('отсутствие заголовка — отклоняется', () => {
    expect(service.validateSignature(rawBody, undefined)).toBe(false);
  });

  it('неверная длина hex — отклоняется (без exception)', () => {
    expect(service.validateSignature(rawBody, '00deadbeef')).toBe(false);
  });

  it('пустой webhook-секрет — всегда отклоняется', () => {
    const noSecret = makeService({ YOOKASSA_WEBHOOK_SECRET: '' });
    expect(noSecret.validateSignature(rawBody, correctSig)).toBe(false);
  });
});

describe('YookassaService.parseNotification', () => {
  const service = makeService({});

  it('извлекает paymentId, status и orderId из metadata', () => {
    const out = service.parseNotification({
      event: 'payment.succeeded',
      object: { id: 'pay_42', status: 'succeeded', metadata: { orderId: 'ord_1' } },
    });
    expect(out).toEqual({ paymentId: 'pay_42', status: 'succeeded', orderId: 'ord_1' });
  });

  it('mapит неожиданный status в "unknown"', () => {
    const out = service.parseNotification({
      event: 'payment.refund.succeeded',
      object: { id: 'pay_42', status: 'refunded' },
    });
    expect(out.status).toBe('unknown');
  });

  it('orderId=null если metadata отсутствует', () => {
    const out = service.parseNotification({
      event: 'payment.succeeded',
      object: { id: 'pay_42', status: 'succeeded' },
    });
    expect(out.orderId).toBeNull();
  });
});

describe('YookassaService.createPayment (mock-mode)', () => {
  it('без shop/secret возвращает mock paymentUrl с orderId в пути', async () => {
    const service = makeService({});
    const r = await service.createPayment({
      orderId: 'ord_xyz',
      amountRub: 199900,
      description: 'TOP 7d',
      returnUrl: 'http://localhost:3000/me/orders',
    });
    expect(r.paymentId).toMatch(/^mock_/);
    expect(r.paymentUrl).toContain('/billing/mock-pay/ord_xyz');
  });
});
