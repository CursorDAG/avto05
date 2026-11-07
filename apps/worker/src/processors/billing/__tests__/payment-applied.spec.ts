// [contract-change 2026-10-31] Регрессия на главный баг: оплата «ТОП» не
// должна стирать активное «Срочно» (и наоборот). Один тип продвижения =
// отдельная строка ListingPromotion, merge делает mergePromotions.
//
// BullMQ мокается целиком: Worker/Queue не должны подключаться к Redis.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  queues: [] as Array<{
    name: string;
    add: ReturnType<typeof vi.fn> | ((...args: never[]) => Promise<unknown>);
  }>,
  workers: [] as Array<{
    name: string;
    processor: (job: { data: { orderId: string } }) => Promise<unknown>;
  }>,
}));

vi.mock('bullmq', () => {
  class Queue {
    name: string;
    add = vi.fn().mockResolvedValue(undefined);
    close = vi.fn().mockResolvedValue(undefined);
    constructor(name: string) {
      this.name = name;
      mocks.queues.push(this as never);
    }
  }
  class Worker {
    name: string;
    processor: (job: { data: { orderId: string } }) => Promise<unknown>;
    on = vi.fn();
    close = vi.fn().mockResolvedValue(undefined);
    constructor(name: string, processor: (job: { data: { orderId: string } }) => Promise<unknown>) {
      this.name = name;
      this.processor = processor;
      mocks.workers.push(this as never);
    }
  }
  return { Queue, Worker };
});

import { createPaymentAppliedRuntime } from '../payment-applied.processor.js';

const DAY_MS = 24 * 3600 * 1000;

function makeLogger(): never {
  const logger = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    child: vi.fn(() => logger),
  };
  return logger as never;
}

interface TxMock {
  $queryRaw: ReturnType<typeof vi.fn>;
  listing: { findUnique: ReturnType<typeof vi.fn> };
  listingPromotion: {
    findMany: ReturnType<typeof vi.fn>;
    deleteMany: ReturnType<typeof vi.fn>;
    createMany: ReturnType<typeof vi.fn>;
  };
}

function makeDeps(options: {
  order: Record<string, unknown> | null;
  listing: Record<string, unknown> | null;
  currentPromotions: Array<{ type: string; until: Date }>;
}) {
  const tx: TxMock = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'l1' }]),
    listing: { findUnique: vi.fn().mockResolvedValue(options.listing) },
    listingPromotion: {
      findMany: vi.fn().mockResolvedValue(options.currentPromotions),
      deleteMany: vi.fn().mockResolvedValue({ count: options.currentPromotions.length }),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
  };
  const prisma = {
    order: { findUnique: vi.fn().mockResolvedValue(options.order) },
    $transaction: vi.fn(async (fn: (client: TxMock) => Promise<unknown>) => fn(tx)),
  };
  const redis = {} as never;
  const runtime = createPaymentAppliedRuntime({
    redis,
    prisma: prisma as never,
    logger: makeLogger(),
    createWorkerConnection: () => redis,
  });
  return { runtime, prisma, tx };
}

function makeOrder(kind: string, durationDays: number | null): Record<string, unknown> {
  return {
    id: 'o1',
    status: 'PAID',
    userId: 'u1',
    listingId: 'l1',
    tariff: { durationDays, features: { kind, promotionDays: durationDays } },
  };
}

async function runJob(
  runtime: ReturnType<typeof createPaymentAppliedRuntime>,
  orderId = 'o1',
): Promise<unknown> {
  return (runtime.worker as unknown as { processor: (job: unknown) => Promise<unknown> }).processor(
    {
      data: { orderId },
    },
  );
}

describe('payment-applied: независимые продвижения', () => {
  beforeEach(() => {
    mocks.queues.length = 0;
    mocks.workers.length = 0;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('оплата TOP при активном URGENT → оба типа сохранены, URGENT не тронут', async () => {
    const urgentUntil = new Date(Date.now() + 2 * DAY_MS);
    const { runtime, tx } = makeDeps({
      order: makeOrder('TOP', 7),
      listing: { id: 'l1' },
      currentPromotions: [{ type: 'URGENT', until: urgentUntil }],
    });

    const result = await runJob(runtime);
    expect(result).toEqual({ applied: 'promotion', listingId: 'l1' });

    expect(tx.listingPromotion.deleteMany).toHaveBeenCalledOnce();
    expect(tx.listingPromotion.createMany).toHaveBeenCalledOnce();
    const data = tx.listingPromotion.createMany.mock.calls[0]![0].data as Array<{
      type: string;
      until: Date;
    }>;
    expect(data.map((row) => row.type)).toEqual(['URGENT', 'TOP']);

    const urgent = data.find((row) => row.type === 'URGENT')!;
    expect(urgent.until.toISOString()).toBe(urgentUntil.toISOString());

    const top = data.find((row) => row.type === 'TOP')!;
    expect(top.until.getTime()).toBeGreaterThan(Date.now() + 6 * DAY_MS);
  });

  it('оплата URGENT при активном TOP → оба типа сохранены', async () => {
    const topUntil = new Date(Date.now() + 5 * DAY_MS);
    const { runtime, tx } = makeDeps({
      order: makeOrder('URGENT', 3),
      listing: { id: 'l1' },
      currentPromotions: [{ type: 'TOP', until: topUntil }],
    });

    await runJob(runtime);

    const data = tx.listingPromotion.createMany.mock.calls[0]![0].data as Array<{
      type: string;
      until: Date;
    }>;
    expect(data.map((row) => row.type)).toEqual(['URGENT', 'TOP']);
    expect(data.find((row) => row.type === 'TOP')!.until.toISOString()).toBe(
      topUntil.toISOString(),
    );
  });

  it('повторная оплата того же типа продлевает срок (остаток + длительность)', async () => {
    const remaining = new Date(Date.now() + 2 * DAY_MS);
    const { runtime, tx } = makeDeps({
      order: makeOrder('TOP', 7),
      listing: { id: 'l1' },
      currentPromotions: [{ type: 'TOP', until: remaining }],
    });

    await runJob(runtime);

    const data = tx.listingPromotion.createMany.mock.calls[0]![0].data as Array<{
      type: string;
      until: Date;
    }>;
    expect(data).toHaveLength(1);
    expect(data[0]!.type).toBe('TOP');
    expect(data[0]!.until.getTime()).toBe(remaining.getTime() + 7 * DAY_MS);
  });

  it('эмит PAYLOAD: снимок promotions + reason PAID, jobId без двоеточий', async () => {
    const urgentUntil = new Date(Date.now() + 2 * DAY_MS);
    const { runtime } = makeDeps({
      order: makeOrder('TOP', 7),
      listing: { id: 'l1' },
      currentPromotions: [{ type: 'URGENT', until: urgentUntil }],
    });

    await runJob(runtime);

    const queue = mocks.queues[0] as unknown as {
      add: ReturnType<typeof vi.fn>;
    };
    expect(queue.add).toHaveBeenCalledOnce();
    const [jobName, payload, options] = queue.add.mock.calls[0]!;
    expect(jobName).toBe('changed');
    expect(payload).toMatchObject({ listingId: 'l1', reason: 'PAID' });
    expect(payload.promotions.map((p: { type: string }) => p.type)).toEqual(['URGENT', 'TOP']);
    expect(payload.promotions[0].until).toBe(urgentUntil.toISOString());
    expect(options.jobId).toMatch(/^promo-l1-URGENT-\d+_TOP-\d+$/);
    expect(options.jobId).not.toContain(':');
  });

  it('листинг не найден → skipped, продвижения не пишутся и событие не эмитится', async () => {
    const { runtime, tx } = makeDeps({
      order: makeOrder('TOP', 7),
      listing: null,
      currentPromotions: [],
    });

    const result = await runJob(runtime);
    expect(result).toEqual({ skipped: 'listing-not-found' });
    expect(tx.listingPromotion.deleteMany).not.toHaveBeenCalled();
    expect(tx.listingPromotion.createMany).not.toHaveBeenCalled();
    expect(mocks.queues[0]!.add as ReturnType<typeof vi.fn>).not.toHaveBeenCalled();
  });

  it('заказ не PAID → пропуск без транзакции', async () => {
    const { runtime, prisma } = makeDeps({
      order: { ...makeOrder('TOP', 7), status: 'PENDING' },
      listing: { id: 'l1' },
      currentPromotions: [],
    });

    const result = await runJob(runtime);
    expect(result).toEqual({ skipped: 'not-paid' });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
