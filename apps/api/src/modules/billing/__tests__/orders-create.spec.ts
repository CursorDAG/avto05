import { describe, expect, it, vi } from 'vitest';

import { OrdersService } from '../orders.service.js';

function buildPrismaMock(opts: {
  listing?: { id: string; authorId: string; deletedAt: Date | null } | null;
  user?: { isDealer: boolean } | null;
}) {
  const created = { id: 'ord_new', userId: 'usr_1', tariffId: 'trf_1' };
  const updates: Array<{ where: unknown; data: unknown }> = [];

  const tx = {
    order: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        ...created,
        ...data,
      })),
    },
  };

  return {
    updates,
    prisma: {
      listing: {
        findUnique: vi.fn(async () => opts.listing ?? null),
      },
      user: {
        findUnique: vi.fn(async () => opts.user ?? null),
      },
      order: {
        update: vi.fn(async (args: { where: unknown; data: unknown }) => {
          updates.push(args);
          return { ...created };
        }),
      },
      $transaction: vi.fn(async (cb: (t: typeof tx) => Promise<unknown>) => cb(tx)),
    },
  };
}

function makeService(deps: {
  prisma: unknown;
  tariffs: { getByCodeOrThrow: ReturnType<typeof vi.fn>; features: ReturnType<typeof vi.fn> };
  yookassa: { createPayment: ReturnType<typeof vi.fn> };
  analytics: { capture: ReturnType<typeof vi.fn> };
}) {
  return new OrdersService(
    deps.prisma as never,
    deps.tariffs as never,
    deps.yookassa as never,
    { enqueuePaymentApplied: vi.fn() } as never,
    { emit: vi.fn(() => true) } as never,
    { set: vi.fn() } as never,
    { NEXT_PUBLIC_SITE_URL: 'http://localhost:3000' } as never,
    deps.analytics as never,
  );
}

describe('OrdersService.createOrder — analytics', () => {
  it('эмитит billing.order.created с tier и amountKopecks после успешного создания', async () => {
    const tariff = { id: 'trf_1', code: 'TOP_7D', name: 'Top 7 days', priceRub: 19900 };
    const { prisma } = buildPrismaMock({
      listing: { id: 'lst_1', authorId: 'usr_1', deletedAt: null },
    });
    const tariffs = {
      getByCodeOrThrow: vi.fn(async () => tariff),
      features: vi.fn(() => ({ kind: 'PROMOTION' })),
    };
    const yookassa = {
      createPayment: vi.fn(async () => ({ paymentId: 'pay_1', paymentUrl: 'https://yk/pay' })),
    };
    const analytics = { capture: vi.fn() };

    const svc = makeService({ prisma, tariffs, yookassa, analytics });

    const result = await svc.createOrder({
      userId: 'usr_1',
      tariffCode: 'TOP_7D',
      listingId: 'lst_1',
    });

    expect(result.paymentUrl).toBe('https://yk/pay');
    expect(analytics.capture).toHaveBeenCalledTimes(1);
    expect(analytics.capture).toHaveBeenCalledWith({
      distinctId: 'usr_1',
      event: 'billing.order.created',
      properties: {
        orderId: expect.any(String),
        userId: 'usr_1',
        tier: 'TOP_7D',
        amountKopecks: 19900 * 100,
      },
    });
  });

  it('не эмитит событие, если tariff lookup упал (NotFoundException до create)', async () => {
    const { prisma } = buildPrismaMock({});
    const tariffs = {
      getByCodeOrThrow: vi.fn(async () => {
        throw new Error('Tariff not found');
      }),
      features: vi.fn(),
    };
    const yookassa = { createPayment: vi.fn() };
    const analytics = { capture: vi.fn() };

    const svc = makeService({ prisma, tariffs, yookassa, analytics });

    await expect(
      svc.createOrder({ userId: 'usr_1', tariffCode: 'NOPE' }),
    ).rejects.toThrow();

    expect(analytics.capture).not.toHaveBeenCalled();
    expect(yookassa.createPayment).not.toHaveBeenCalled();
  });
});
