import { describe, expect, it, vi } from 'vitest';

import { OrdersService } from '../orders.service.js';

interface MockOrder {
  id: string;
  userId: string;
  tariffId: string;
  listingId: string | null;
  amountRub: number;
  status: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
  provider: string;
  providerId: string | null;
  paidAt: Date | null;
  tariff: { id: string; code: string };
}

function buildPrismaMock(initialOrder: MockOrder) {
  const state = { order: { ...initialOrder } };
  const events: unknown[] = [];

  const tx = {
    order: {
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        if (where.id !== state.order.id) throw new Error('order not found');
        Object.assign(state.order, data);
        return { ...state.order };
      }),
    },
    paymentEvent: {
      create: vi.fn(async ({ data }: { data: unknown }) => {
        events.push(data);
        return { id: `evt_${events.length}`, ...(data as object) };
      }),
    },
  };

  return {
    state,
    events,
    prisma: {
      order: {
        findFirst: vi.fn(async ({ where }: { where: { providerId?: string } }) => {
          if (where.providerId && where.providerId === state.order.providerId) {
            return { ...state.order };
          }
          return null;
        }),
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
          if (where.id === state.order.id) return { ...state.order };
          return null;
        }),
      },
      paymentEvent: { create: tx.paymentEvent.create },
      $transaction: vi.fn(async (cb: (t: typeof tx) => Promise<unknown>) => cb(tx)),
    },
  };
}

function buildRedisMock(): { redis: { set: ReturnType<typeof vi.fn> }; takenKeys: Set<string> } {
  const taken = new Set<string>();
  return {
    takenKeys: taken,
    redis: {
      set: vi.fn(async (key: string, _v: string, _ex: string, _ttl: number, _nx: string) => {
        if (taken.has(key)) return null;
        taken.add(key);
        return 'OK';
      }),
    },
  };
}

function makeService(overrides: {
  prisma: unknown;
  redis: unknown;
  events?: { enqueuePaymentApplied: ReturnType<typeof vi.fn> };
  eventBus?: { emit: ReturnType<typeof vi.fn> };
  analytics?: { capture: ReturnType<typeof vi.fn> };
}) {
  const events = overrides.events ?? {
    enqueuePaymentApplied: vi.fn(async () => undefined),
  };
  const eventBus = overrides.eventBus ?? { emit: vi.fn(() => true) };
  const analytics = overrides.analytics ?? { capture: vi.fn() };
  return new OrdersService(
    overrides.prisma as never,
    {} as never,
    {} as never,
    events as never,
    eventBus as never,
    overrides.redis as never,
    {} as never,
    analytics as never,
  );
}

const baseOrder: MockOrder = {
  id: 'ord_1',
  userId: 'usr_1',
  tariffId: 'trf_top7',
  listingId: 'lst_1',
  amountRub: 19900,
  status: 'PENDING',
  provider: 'YOOKASSA',
  providerId: 'pay_yk_1',
  paidAt: null,
  tariff: { id: 'trf_top7', code: 'TOP_7D' },
};

describe('OrdersService.applyWebhook', () => {
  it('первый succeeded webhook → переводит Order в PAID и эмитит события', async () => {
    const { prisma, state, events: pe } = buildPrismaMock({ ...baseOrder });
    const { redis } = buildRedisMock();
    const events = { enqueuePaymentApplied: vi.fn(async () => undefined) };
    const eventBus = { emit: vi.fn(() => true) };
    const analytics = { capture: vi.fn() };
    const svc = makeService({ prisma, redis, events, eventBus, analytics });

    const r = await svc.applyWebhook({
      rawPayload: { event: 'payment.succeeded', object: { id: 'pay_yk_1', status: 'succeeded' } },
      orderId: null,
      paymentId: 'pay_yk_1',
      status: 'succeeded',
      signatureValid: true,
    });

    expect(r.status).toBe('PAID');
    expect(state.order.status).toBe('PAID');
    expect(state.order.paidAt).toBeInstanceOf(Date);
    expect(events.enqueuePaymentApplied).toHaveBeenCalledWith('ord_1');
    expect(eventBus.emit).toHaveBeenCalledWith('notification.event', expect.objectContaining({ type: 'billing.payment-success' }));
    expect(analytics.capture).toHaveBeenCalledWith({
      distinctId: 'usr_1',
      event: 'billing.order.paid',
      properties: {
        orderId: 'ord_1',
        userId: 'usr_1',
        tier: 'TOP_7D',
        amountKopecks: 19900 * 100,
      },
    });
    expect(pe).toHaveLength(1);
  });

  it('повторный succeeded webhook (тот же paymentId+status) → duplicate, без побочных эффектов', async () => {
    const { prisma, state, events: pe } = buildPrismaMock({ ...baseOrder });
    const { redis } = buildRedisMock();
    const events = { enqueuePaymentApplied: vi.fn(async () => undefined) };
    const eventBus = { emit: vi.fn(() => true) };
    const svc = makeService({ prisma, redis, events, eventBus });

    const args = {
      rawPayload: { event: 'payment.succeeded' },
      orderId: null,
      paymentId: 'pay_yk_1',
      status: 'succeeded' as const,
      signatureValid: true,
    };

    const first = await svc.applyWebhook(args);
    const second = await svc.applyWebhook(args);

    expect(first.status).toBe('PAID');
    expect(second.status).toBe('duplicate');
    const successEmits = (eventBus.emit.mock.calls as unknown as Array<[string, { type?: string }]>).filter(
      ([ch, ev]) => ch === 'notification.event' && ev?.type === 'billing.payment-success',
    );
    expect(successEmits).toHaveLength(1);
    expect(events.enqueuePaymentApplied).toHaveBeenCalledOnce();
    expect(state.order.status).toBe('PAID');
    expect(pe).toHaveLength(1);
  });

  it('canceled webhook → FAILED, эмит payment-failed', async () => {
    const { prisma, state } = buildPrismaMock({ ...baseOrder });
    const { redis } = buildRedisMock();
    const events = { enqueuePaymentApplied: vi.fn(async () => undefined) };
    const eventBus = { emit: vi.fn(() => true) };
    const analytics = { capture: vi.fn() };
    const svc = makeService({ prisma, redis, events, eventBus, analytics });

    const r = await svc.applyWebhook({
      rawPayload: { event: 'payment.canceled' },
      orderId: null,
      paymentId: 'pay_yk_1',
      status: 'canceled',
      signatureValid: true,
    });

    expect(r.status).toBe('FAILED');
    expect(state.order.status).toBe('FAILED');
    expect(state.order.paidAt).toBeNull();
    expect(eventBus.emit).toHaveBeenCalledWith('notification.event', expect.objectContaining({ type: 'billing.payment-failed' }));
    expect(events.enqueuePaymentApplied).not.toHaveBeenCalled();
    expect(analytics.capture).toHaveBeenCalledWith({
      distinctId: 'usr_1',
      event: 'billing.order.failed',
      properties: {
        orderId: 'ord_1',
        userId: 'usr_1',
        reason: 'yookassa:canceled',
      },
    });
  });

  it('webhook на уже PAID Order → already-final, без повторных эффектов', async () => {
    const { prisma, events: pe } = buildPrismaMock({
      ...baseOrder,
      status: 'PAID',
      paidAt: new Date('2026-04-30T00:00:00Z'),
    });
    const { redis } = buildRedisMock();
    const events = { enqueuePaymentApplied: vi.fn(async () => undefined) };
    const eventBus = { emit: vi.fn(() => true) };
    const svc = makeService({ prisma, redis, events, eventBus });

    const r = await svc.applyWebhook({
      rawPayload: { event: 'payment.succeeded' },
      orderId: null,
      paymentId: 'pay_yk_1',
      status: 'succeeded',
      signatureValid: true,
    });

    expect(r.status).toBe('already-final');
    expect(eventBus.emit).not.toHaveBeenCalled();
    expect(events.enqueuePaymentApplied).not.toHaveBeenCalled();
    expect(pe).toHaveLength(1);
  });
});
