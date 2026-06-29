import { describe, expect, it, vi } from 'vitest';

import type { WorkerEnv } from '../config/env.js';
import { runExpireBatch } from '../processors/listing-expire.processor.js';

const env = {
  LISTING_EXPIRY_DAYS: 60,
} as unknown as WorkerEnv;

const log = {
  info: vi.fn(),
  error: vi.fn(),
  warn: vi.fn(),
  debug: vi.fn(),
  child: () => log,
} as never;

interface FakeListing {
  id: string;
  status: 'PUBLISHED' | 'EXPIRED';
  publishedAt: Date | null;
  deletedAt: Date | null;
}

function makePrisma(initial: FakeListing[]): { prisma: never; history: Array<Record<string, unknown>> } {
  const listings = new Map(initial.map((l) => [l.id, { ...l }]));
  const history: Array<Record<string, unknown>> = [];

  const findMany = async (args: { where: Record<string, unknown>; take?: number }) => {
    const w = args.where as {
      status?: string;
      deletedAt?: null;
      publishedAt?: { lt: Date };
      id?: { in: string[] };
    };
    let rows = [...listings.values()];
    if (w.status) rows = rows.filter((l) => l.status === w.status);
    if ('deletedAt' in w) rows = rows.filter((l) => l.deletedAt === null);
    if (w.publishedAt?.lt)
      rows = rows.filter((l) => l.publishedAt && l.publishedAt < w.publishedAt!.lt);
    if (w.id?.in) rows = rows.filter((l) => w.id!.in.includes(l.id));
    rows.sort((a, b) =>
      (a.publishedAt?.getTime() ?? 0) - (b.publishedAt?.getTime() ?? 0),
    );
    return args.take ? rows.slice(0, args.take) : rows;
  };

  const updateMany = async (args: {
    where: { id: { in: string[] }; status?: string };
    data: { status: 'EXPIRED' };
  }) => {
    let count = 0;
    for (const id of args.where.id.in) {
      const l = listings.get(id);
      if (!l) continue;
      if (args.where.status && l.status !== args.where.status) continue;
      l.status = args.data.status;
      count++;
    }
    return { count };
  };

  const tx = {
    listing: { findMany, updateMany },
    listingHistory: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        history.push(data);
        return data;
      },
    },
  };

  const prisma = {
    listing: { findMany },
    $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
  };

  return { prisma: prisma as never, history };
}

describe('runExpireBatch', () => {
  it('expires only PUBLISHED listings older than cutoff and writes audit', async () => {
    const old = new Date(Date.now() - 100 * 24 * 3600 * 1000);
    const recent = new Date(Date.now() - 10 * 24 * 3600 * 1000);
    const { prisma, history } = makePrisma([
      { id: 'a', status: 'PUBLISHED', publishedAt: old, deletedAt: null },
      { id: 'b', status: 'PUBLISHED', publishedAt: recent, deletedAt: null },
      {
        id: 'c',
        status: 'PUBLISHED',
        publishedAt: old,
        deletedAt: new Date(),
      },
    ]);

    const res = await runExpireBatch(prisma, env, log);
    expect(res.expiredCount).toBe(1);
    expect(history).toHaveLength(1);
    expect(history[0]!.listingId).toBe('a');
    expect(history[0]!.action).toBe('EXPIRED');
    expect(history[0]!.actorId).toBeNull();
    expect(history[0]!.actorRole).toBeNull();
  });

  it('returns zero when nothing to expire', async () => {
    const { prisma, history } = makePrisma([
      {
        id: 'fresh',
        status: 'PUBLISHED',
        publishedAt: new Date(),
        deletedAt: null,
      },
    ]);
    const res = await runExpireBatch(prisma, env, log);
    expect(res.expiredCount).toBe(0);
    expect(history).toHaveLength(0);
  });

  it('processes large sets in chunks', async () => {
    const old = new Date(Date.now() - 100 * 24 * 3600 * 1000);
    const seed: FakeListing[] = [];
    for (let i = 0; i < 250; i++) {
      seed.push({
        id: `id-${i}`,
        status: 'PUBLISHED',
        publishedAt: old,
        deletedAt: null,
      });
    }
    const { prisma, history } = makePrisma(seed);
    const res = await runExpireBatch(prisma, env, log);
    expect(res.expiredCount).toBe(250);
    expect(res.chunks).toBeGreaterThanOrEqual(3);
    expect(history).toHaveLength(250);
  });
});
