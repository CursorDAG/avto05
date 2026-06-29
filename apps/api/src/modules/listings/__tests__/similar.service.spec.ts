import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ListingSimilarService,
  SIMILAR_CACHE_TTL_SECONDS,
  SIMILAR_CANDIDATE_POOL,
  SIMILAR_DEFAULT_LIMIT,
  SIMILAR_MAX_LIMIT,
  SIMILAR_MIN_LIMIT,
} from '../similar.service.js';

type ListingRow = {
  id: string;
  shortId: string;
  status: string;
  deletedAt: Date | null;
  categoryId: string;
  brandId: string;
  modelId: string;
  regionId: string;
  year: number;
  price: Prisma.Decimal;
  currency: string;
  title: string;
  mileage: number;
  bodyType: string;
  fuelType: string;
  transmission: string;
  brandName: string;
  modelName: string;
  cityName: string;
  regionName: string;
  publishedAt: Date | null;
  promotionType: string | null;
  photos: unknown[];
};

const NOW = new Date('2026-04-01T00:00:00Z');

function row(overrides: Partial<ListingRow>): ListingRow {
  return {
    id: 'seed',
    shortId: 'SEED01',
    status: 'PUBLISHED',
    deletedAt: null,
    categoryId: 'cat-cars',
    brandId: 'brand-toyota',
    modelId: 'model-camry',
    regionId: 'region-dag',
    year: 2020,
    price: new Prisma.Decimal('1000000.00'),
    currency: 'RUB',
    title: 'Toyota Camry',
    mileage: 50000,
    bodyType: 'SEDAN',
    fuelType: 'PETROL',
    transmission: 'AUTOMATIC',
    brandName: 'Toyota',
    modelName: 'Camry',
    cityName: 'Махачкала',
    regionName: 'Дагестан',
    publishedAt: NOW,
    promotionType: null,
    photos: [],
    ...overrides,
  };
}

function build(opts: {
  seed?: ListingRow | null;
  candidates?: ListingRow[];
  cache?: string | null;
}) {
  const seedValue: ListingRow | null = 'seed' in opts
    ? opts.seed ?? null
    : row({});
  const findFirst = vi.fn().mockResolvedValue(seedValue);
  const findMany = vi.fn().mockResolvedValue(opts.candidates ?? []);
  const prisma = {
    listing: { findFirst, findMany },
  } as unknown as ConstructorParameters<typeof ListingSimilarService>[0];

  const cacheStore = new Map<string, string>();
  if (opts.cache) {
    cacheStore.set('__last', opts.cache);
  }
  const get = vi.fn(async (key: string) => cacheStore.get(key) ?? null);
  const set = vi.fn(async (key: string, value: string, ..._rest: unknown[]) => {
    cacheStore.set(key, value);
    return 'OK';
  });
  const redis = { get, set } as unknown as ConstructorParameters<
    typeof ListingSimilarService
  >[1];

  const service = new ListingSimilarService(prisma, redis);
  return { service, findFirst, findMany, get, set, cacheStore };
}

describe('ListingSimilarService', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it('404 если listing не найден', async () => {
    const { service } = build({ seed: null });
    await expect(service.getSimilar('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('404 если status != PUBLISHED', async () => {
    const { service } = build({ seed: row({ status: 'ARCHIVED' }) });
    await expect(service.getSimilar('seed')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('404 если soft-deleted', async () => {
    const { service } = build({
      seed: row({ deletedAt: new Date('2026-03-01') }),
    });
    await expect(service.getSimilar('seed')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('cache hit — возвращает payload без запроса к Prisma findMany', async () => {
    const cachedPayload = JSON.stringify({
      items: [
        { id: 'x1', score: 245, title: 'cached', shortId: 'X1' },
        { id: 'x2', score: 200, title: 'cached2', shortId: 'X2' },
      ],
      generatedAt: '2026-04-29T10:00:00.000Z',
    });
    const { service, findMany, get, set } = build({
      seed: row({}),
      cache: cachedPayload,
    });
    get.mockImplementationOnce(async () => cachedPayload);

    const result = await service.getSimilar('seed');
    expect(result.cached).toBe(true);
    expect(result.generatedAt).toBe('2026-04-29T10:00:00.000Z');
    expect(result.items).toHaveLength(2);
    expect(findMany).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
  });

  it('cache miss — вызывает Prisma, кеширует с TTL', async () => {
    const { service, findMany, get, set } = build({
      seed: row({}),
      candidates: [
        row({ id: 'c1', shortId: 'C1', price: new Prisma.Decimal('1050000') }),
        row({
          id: 'c2',
          shortId: 'C2',
          modelId: 'model-corolla',
          modelName: 'Corolla',
          price: new Prisma.Decimal('900000'),
        }),
      ],
    });

    const result = await service.getSimilar('seed');
    expect(result.cached).toBe(false);
    expect(typeof result.generatedAt).toBe('string');
    expect(get).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledTimes(1);

    const setCall = set.mock.calls[0]!;
    expect(setCall[0]).toBe('listing:similar:seed:12');
    expect(setCall[2]).toBe('EX');
    expect(setCall[3]).toBe(SIMILAR_CACHE_TTL_SECONDS);

    expect(result.items).toHaveLength(2);
    expect(result.items[0]!.id).toBe('c1');
    expect(result.items[0]!.score).toBeGreaterThan(result.items[1]!.score);
  });

  it('фильтрует по categoryId + brandId + status=PUBLISHED + id != seedId + deletedAt null', async () => {
    const { service, findMany } = build({
      seed: row({}),
      candidates: [],
    });
    await service.getSimilar('seed');

    const args = findMany.mock.calls[0]![0] as {
      where: Record<string, unknown>;
      take: number;
    };
    expect(args.where).toMatchObject({
      status: 'PUBLISHED',
      deletedAt: null,
      categoryId: 'cat-cars',
      brandId: 'brand-toyota',
      id: { not: 'seed' },
    });
    expect(args.take).toBe(SIMILAR_CANDIDATE_POOL);
  });

  it('clamp limit снизу до 1', async () => {
    const { service, set } = build({ seed: row({}) });
    await service.getSimilar('seed', 0);
    expect(set.mock.calls[0]![0]).toBe(`listing:similar:seed:${SIMILAR_MIN_LIMIT}`);
  });

  it('clamp limit сверху до 24', async () => {
    const { service, set } = build({ seed: row({}) });
    await service.getSimilar('seed', 1000);
    expect(set.mock.calls[0]![0]).toBe(`listing:similar:seed:${SIMILAR_MAX_LIMIT}`);
  });

  it('default limit = 12', async () => {
    const { service, set } = build({ seed: row({}) });
    await service.getSimilar('seed');
    expect(set.mock.calls[0]![0]).toBe(`listing:similar:seed:${SIMILAR_DEFAULT_LIMIT}`);
  });

  it('сортирует кандидатов по score DESC', async () => {
    const low = row({
      id: 'low',
      shortId: 'LOW',
      modelId: 'model-corolla',
      modelName: 'Corolla',
      regionId: 'region-other',
      regionName: 'Москва',
      year: 2017,
      price: new Prisma.Decimal('600000'),
    });
    const high = row({
      id: 'high',
      shortId: 'HIGH',
      price: new Prisma.Decimal('1050000'),
    });
    const { service } = build({
      seed: row({}),
      candidates: [low, high],
    });

    const result = await service.getSimilar('seed');
    expect(result.items.map((i) => i.id)).toEqual(['high', 'low']);
  });

  it('повреждённый cache игнорируется и пересобирается', async () => {
    const { service, findMany, set } = build({
      seed: row({}),
      candidates: [row({ id: 'c1', shortId: 'C1' })],
      cache: '{broken',
    });

    const result = await service.getSimilar('seed');
    expect(result.cached).toBe(false);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledTimes(1);
  });
});
