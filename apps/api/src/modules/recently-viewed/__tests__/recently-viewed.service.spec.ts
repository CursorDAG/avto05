import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  RecentlyViewedService,
  RECENTLY_VIEWED_DEFAULT_LIMIT,
  RECENTLY_VIEWED_MAX_STORED,
  RECENTLY_VIEWED_TTL_SECONDS,
} from '../recently-viewed.service.js';

type ListingRow = {
  id: string;
  shortId: string;
  title: string;
  price: Prisma.Decimal;
  currency: string;
  status: string;
  promotionType: string | null;
  deletedAt: Date | null;
  photos: Array<{
    id: string;
    url: string;
    thumbUrl: string;
    width: number;
    height: number;
    sortOrder: number;
    blurredPlateUrl: string | null;
  }>;
};

function listing(overrides: Partial<ListingRow>): ListingRow {
  return {
    id: 'l1',
    shortId: 'AB12CD',
    title: 'Toyota Camry',
    price: new Prisma.Decimal('1000000.00'),
    currency: 'RUB',
    status: 'PUBLISHED',
    promotionType: null,
    deletedAt: null,
    photos: [
      {
        id: 'p1',
        url: 'https://cdn/l1.jpg',
        thumbUrl: 'https://cdn/l1-thumb.jpg',
        width: 1200,
        height: 800,
        sortOrder: 0,
        blurredPlateUrl: null,
      },
    ],
    ...overrides,
  };
}

interface RedisCall {
  cmd: string;
  args: unknown[];
}

function buildRedis() {
  const store = new Map<string, Array<{ member: string; score: number }>>();
  const ttls = new Map<string, number>();
  const calls: RedisCall[] = [];

  function getSet(key: string) {
    let arr = store.get(key);
    if (!arr) {
      arr = [];
      store.set(key, arr);
    }
    return arr;
  }

  const zadd = vi.fn(async (key: string, score: number, member: string) => {
    calls.push({ cmd: 'zadd', args: [key, score, member] });
    const arr = getSet(key);
    const existingIdx = arr.findIndex((x) => x.member === member);
    if (existingIdx >= 0) {
      arr[existingIdx] = { member, score };
      return 0;
    }
    arr.push({ member, score });
    return 1;
  });

  const zremrangebyrank = vi.fn(
    async (key: string, start: number, stop: number) => {
      calls.push({ cmd: 'zremrangebyrank', args: [key, start, stop] });
      const arr = store.get(key);
      if (!arr || arr.length === 0) return 0;
      const sorted = [...arr].sort((a, b) => a.score - b.score);
      const len = sorted.length;
      const s = start < 0 ? Math.max(0, len + start) : start;
      const e = stop < 0 ? len + stop : stop;
      if (s > e || s >= len) return 0;
      const toRemove = new Set(
        sorted.slice(s, Math.min(len, e + 1)).map((x) => x.member),
      );
      const next = arr.filter((x) => !toRemove.has(x.member));
      store.set(key, next);
      return toRemove.size;
    },
  );

  const zrevrange = vi.fn(
    async (key: string, start: number, stop: number, withscores?: string) => {
      calls.push({ cmd: 'zrevrange', args: [key, start, stop, withscores] });
      const arr = store.get(key) ?? [];
      const sorted = [...arr].sort((a, b) => b.score - a.score);
      const slice = sorted.slice(start, stop + 1);
      if (withscores === 'WITHSCORES') {
        const out: string[] = [];
        for (const { member, score } of slice) {
          out.push(member, String(score));
        }
        return out;
      }
      return slice.map((x) => x.member);
    },
  );

  const zcard = vi.fn(async (key: string) => {
    calls.push({ cmd: 'zcard', args: [key] });
    return (store.get(key) ?? []).length;
  });

  const zrem = vi.fn(async (key: string, member: string) => {
    calls.push({ cmd: 'zrem', args: [key, member] });
    const arr = store.get(key);
    if (!arr) return 0;
    const next = arr.filter((x) => x.member !== member);
    store.set(key, next);
    return arr.length - next.length;
  });

  const del = vi.fn(async (key: string) => {
    calls.push({ cmd: 'del', args: [key] });
    const had = store.has(key);
    store.delete(key);
    ttls.delete(key);
    return had ? 1 : 0;
  });

  const expire = vi.fn(async (key: string, seconds: number) => {
    calls.push({ cmd: 'expire', args: [key, seconds] });
    ttls.set(key, seconds);
    return 1;
  });

  function multi() {
    const ops: Array<() => Promise<unknown>> = [];
    const api = {
      zadd(key: string, score: number, member: string) {
        ops.push(() => zadd(key, score, member));
        return api;
      },
      zremrangebyrank(key: string, start: number, stop: number) {
        ops.push(() => zremrangebyrank(key, start, stop));
        return api;
      },
      expire(key: string, seconds: number) {
        ops.push(() => expire(key, seconds));
        return api;
      },
      async exec() {
        const out: unknown[] = [];
        for (const op of ops) out.push(await op());
        return out;
      },
    };
    return api;
  }

  const redis = {
    zadd,
    zremrangebyrank,
    zrevrange,
    zcard,
    zrem,
    del,
    expire,
    multi,
  } as unknown as ConstructorParameters<typeof RecentlyViewedService>[1];

  return { redis, store, ttls, calls };
}

function buildService(opts: {
  listings?: ListingRow[];
} = {}) {
  const findMany = vi.fn(async (args: { where: { id: { in: string[] } } }) => {
    const ids = new Set(args.where.id.in);
    return (opts.listings ?? []).filter(
      (l) => ids.has(l.id) && l.deletedAt === null,
    );
  });
  const prisma = {
    listing: { findMany },
  } as unknown as ConstructorParameters<typeof RecentlyViewedService>[0];

  const redisCtx = buildRedis();
  const service = new RecentlyViewedService(prisma, redisCtx.redis);
  return { service, findMany, ...redisCtx };
}

const USER = 'user-1';
const KEY = `recent:user:${USER}`;

describe('RecentlyViewedService', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it('add — пишет в sorted set с timestamp и ставит TTL', async () => {
    const { service, calls, store, ttls } = buildService();

    await service.add(USER, 'l1', 1700000000000);

    expect(store.get(KEY)).toEqual([
      { member: 'l1', score: 1700000000000 },
    ]);
    expect(ttls.get(KEY)).toBe(RECENTLY_VIEWED_TTL_SECONDS);
    expect(calls.map((c) => c.cmd)).toEqual([
      'zadd',
      'zremrangebyrank',
      'expire',
    ]);
    const trim = calls.find((c) => c.cmd === 'zremrangebyrank')!;
    expect(trim.args).toEqual([KEY, 0, -RECENTLY_VIEWED_MAX_STORED - 1]);
  });

  it('add — дубль перезаписывает старый timestamp (sorted set dedup)', async () => {
    const { service, store } = buildService();

    await service.add(USER, 'l1', 1000);
    await service.add(USER, 'l1', 2000);

    const arr = store.get(KEY)!;
    expect(arr).toHaveLength(1);
    expect(arr[0]).toEqual({ member: 'l1', score: 2000 });
  });

  it('list — возвращает в обратном хронологическом порядке', async () => {
    const { service } = buildService({
      listings: [
        listing({ id: 'l1', shortId: 'AA1111' }),
        listing({ id: 'l2', shortId: 'BB2222' }),
        listing({ id: 'l3', shortId: 'CC3333' }),
      ],
    });

    await service.add(USER, 'l1', 1000);
    await service.add(USER, 'l2', 2000);
    await service.add(USER, 'l3', 3000);

    const res = await service.list(USER, 10);
    expect(res.total).toBe(3);
    expect(res.items.map((i) => i.id)).toEqual(['l3', 'l2', 'l1']);
    expect(res.items[0]!.viewedAt).toBe(
      new Date(3000).toISOString(),
    );
  });

  it('list — пропускает удалённые listings (soft-delete или отсутствующие)', async () => {
    const { service } = buildService({
      listings: [
        listing({ id: 'l1' }),
        listing({ id: 'l2', deletedAt: new Date('2026-03-01') }),
        // l3 вообще нет в БД (удалён физически)
      ],
    });

    await service.add(USER, 'l1', 1000);
    await service.add(USER, 'l2', 2000);
    await service.add(USER, 'l3', 3000);

    const res = await service.list(USER, 10);
    expect(res.items.map((i) => i.id)).toEqual(['l1']);
    // total считается по Redis (он не знает про soft-delete)
    expect(res.total).toBe(3);
  });

  it('list — limit clamp: 0 → 1, 10000 → 100', async () => {
    const { service, calls } = buildService({ listings: [listing({})] });
    await service.add(USER, 'l1', 1000);
    calls.length = 0;

    await service.list(USER, 0);
    const low = calls.find((c) => c.cmd === 'zrevrange')!;
    expect(low.args.slice(0, 3)).toEqual([KEY, 0, 0]);

    calls.length = 0;
    await service.list(USER, 10_000);
    const high = calls.find((c) => c.cmd === 'zrevrange')!;
    expect(high.args.slice(0, 3)).toEqual([KEY, 0, 99]);
  });

  it('list — без записей: пустой список и total=0', async () => {
    const { service, findMany } = buildService();
    const res = await service.list(USER, RECENTLY_VIEWED_DEFAULT_LIMIT);
    expect(res).toEqual({ items: [], total: 0 });
    expect(findMany).not.toHaveBeenCalled();
  });

  it('removeOne — удаляет конкретный listing', async () => {
    const { service, store } = buildService({
      listings: [listing({ id: 'l1' }), listing({ id: 'l2' })],
    });
    await service.add(USER, 'l1', 1000);
    await service.add(USER, 'l2', 2000);

    await service.removeOne(USER, 'l1');

    const arr = store.get(KEY)!;
    expect(arr.map((x) => x.member)).toEqual(['l2']);
  });

  it('clear — удаляет весь ключ', async () => {
    const { service, store } = buildService({
      listings: [listing({ id: 'l1' })],
    });
    await service.add(USER, 'l1', 1000);

    await service.clear(USER);
    expect(store.has(KEY)).toBe(false);
  });

  it('sync — мержит анонимную историю без дубликатов', async () => {
    const { service, store } = buildService({
      listings: [listing({ id: 'l1' }), listing({ id: 'l2' })],
    });
    await service.add(USER, 'l1', 1000);

    const res = await service.sync(USER, [
      { listingId: 'l1', viewedAt: 500 }, // дубль — timestamp будет перезаписан
      { listingId: 'l2', viewedAt: 2000 },
    ]);

    expect(res.merged).toBe(1);
    expect(res.kept).toBe(2);
    const arr = store.get(KEY)!.sort((a, b) => a.score - b.score);
    // l1 перезаписан timestamp-ом 500 из sync'а
    expect(arr).toEqual([
      { member: 'l1', score: 500 },
      { member: 'l2', score: 2000 },
    ]);
  });

  it('sync — пустой массив не меняет состояние', async () => {
    const { service, store } = buildService();
    await service.add(USER, 'l1', 1000);
    const res = await service.sync(USER, []);
    expect(res).toEqual({ merged: 0, kept: 1 });
    expect(store.get(KEY)).toHaveLength(1);
  });

  it('list — primaryPhoto берётся по sortOrder=0', async () => {
    const row = listing({
      id: 'l1',
      photos: [
        {
          id: 'p2',
          url: 'https://cdn/2.jpg',
          thumbUrl: 'https://cdn/2t.jpg',
          width: 100,
          height: 100,
          sortOrder: 1,
          blurredPlateUrl: null,
        },
        {
          id: 'p1',
          url: 'https://cdn/1.jpg',
          thumbUrl: 'https://cdn/1t.jpg',
          width: 100,
          height: 100,
          sortOrder: 0,
          blurredPlateUrl: null,
        },
      ],
    });
    const { service } = buildService({ listings: [row] });
    await service.add(USER, 'l1', 1000);

    const res = await service.list(USER, 10);
    expect(res.items[0]!.primaryPhoto?.id).toBe('p1');
  });

  it('list — price маппится в decimal string', async () => {
    const { service } = buildService({
      listings: [listing({ id: 'l1', price: new Prisma.Decimal('999.5') })],
    });
    await service.add(USER, 'l1', 1000);
    const res = await service.list(USER, 10);
    expect(res.items[0]!.price).toBe('999.50');
  });
});
