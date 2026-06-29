import { describe, expect, it, vi } from 'vitest';

import type { PrismaService } from '../../prisma/prisma.service.js';
import { CatalogCache } from '../catalog.cache.js';
import { CatalogService } from '../catalog.service.js';

function makeCache(initial: Record<string, unknown> = {}): CatalogCache {
  const store = new Map<string, unknown>(Object.entries(initial));
  return {
    get: vi.fn(async (key: string) => store.get(key) ?? null),
    set: vi.fn(async (key: string, value: unknown) => {
      store.set(key, value);
    }),
  } as unknown as CatalogCache;
}

function makePrisma(stubs: unknown): PrismaService {
  return stubs as PrismaService;
}

describe('CatalogService.listPopularBrands', () => {
  it('groups PUBLISHED listings by brand, joins brand meta, sorts DESC', async () => {
    const cache = makeCache();
    const groupBy = vi.fn(async () => [
      { brandId: 'b-toyota', _count: { _all: 10 } },
      { brandId: 'b-lada', _count: { _all: 5 } },
      { brandId: 'b-bmw', _count: { _all: 2 } },
    ]);
    const findMany = vi.fn(async () => [
      { id: 'b-toyota', slug: 'toyota', name: 'Toyota', logoUrl: 'https://x/t.png' },
      { id: 'b-lada', slug: 'lada', name: 'LADA', logoUrl: null },
      { id: 'b-bmw', slug: 'bmw', name: 'BMW', logoUrl: null },
    ]);
    const prisma = makePrisma({
      listing: { groupBy },
      brand: { findMany },
    });
    const svc = new CatalogService(prisma, cache);

    const result = await svc.listPopularBrands(12);

    expect(result.items).toHaveLength(3);
    expect(result.items[0]).toMatchObject({ slug: 'toyota', listingCount: 10 });
    expect(result.items[2]).toMatchObject({ slug: 'bmw', listingCount: 2 });
    expect(groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        by: ['brandId'],
        where: expect.objectContaining({
          status: 'PUBLISHED',
          deletedAt: null,
          brandId: { not: null },
        }),
        take: 12,
      }),
    );
  });

  it('filters out brands with null brandId or missing brand row', async () => {
    const cache = makeCache();
    const groupBy = vi.fn(async () => [
      { brandId: 'b-alive', _count: { _all: 3 } },
      { brandId: null, _count: { _all: 2 } },
      { brandId: 'b-ghost', _count: { _all: 1 } },
    ]);
    const findMany = vi.fn(async () => [
      { id: 'b-alive', slug: 'alive', name: 'Alive', logoUrl: null },
    ]);
    const prisma = makePrisma({
      listing: { groupBy },
      brand: { findMany },
    });
    const svc = new CatalogService(prisma, cache);

    const result = await svc.listPopularBrands(10);

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.slug).toBe('alive');
  });

  it('caches the result — second call bypasses DB', async () => {
    const cache = makeCache();
    const groupBy = vi.fn(async () => [{ brandId: 'b1', _count: { _all: 1 } }]);
    const findMany = vi.fn(async () => [{ id: 'b1', slug: 's', name: 'N', logoUrl: null }]);
    const prisma = makePrisma({
      listing: { groupBy },
      brand: { findMany },
    });
    const svc = new CatalogService(prisma, cache);

    await svc.listPopularBrands(5);
    await svc.listPopularBrands(5);

    expect(groupBy).toHaveBeenCalledOnce();
    expect(findMany).toHaveBeenCalledOnce();
  });

  it('clamps limit into [1, 50]', async () => {
    const cache = makeCache();
    const groupBy = vi.fn(async () => []);
    const prisma = makePrisma({
      listing: { groupBy },
      brand: { findMany: vi.fn(async () => []) },
    });
    const svc = new CatalogService(prisma, cache);

    await svc.listPopularBrands(9999);

    expect(groupBy).toHaveBeenCalledWith(expect.objectContaining({ take: 50 }));
  });
});

describe('CatalogService.listPopularCities', () => {
  it('filters by regionIso when region exists', async () => {
    const cache = makeCache();
    const findUnique = vi.fn(async () => ({ id: 'r-da' }));
    const groupBy = vi.fn(async () => [
      { cityId: 'c-makh', _count: { _all: 20 } },
      { cityId: 'c-derb', _count: { _all: 5 } },
    ]);
    const findMany = vi.fn(async () => [
      {
        id: 'c-makh',
        name: 'Махачкала',
        regionId: 'r-da',
        region: { name: 'Дагестан', iso: 'RU-DA' },
      },
      {
        id: 'c-derb',
        name: 'Дербент',
        regionId: 'r-da',
        region: { name: 'Дагестан', iso: 'RU-DA' },
      },
    ]);
    const prisma = makePrisma({
      region: { findUnique },
      listing: { groupBy },
      city: { findMany },
    });
    const svc = new CatalogService(prisma, cache);

    const result = await svc.listPopularCities('RU-DA', 12);

    expect(result.items[0]).toMatchObject({ name: 'Махачкала', regionIso: 'RU-DA', listingCount: 20 });
    expect(findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { iso: 'RU-DA' } }));
    expect(groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: 'PUBLISHED',
          deletedAt: null,
          regionId: 'r-da',
        }),
      }),
    );
  });

  it('returns empty list when regionIso is unknown, without hitting groupBy', async () => {
    const cache = makeCache();
    const findUnique = vi.fn(async () => null);
    const groupBy = vi.fn();
    const prisma = makePrisma({
      region: { findUnique },
      listing: { groupBy },
      city: { findMany: vi.fn() },
    });
    const svc = new CatalogService(prisma, cache);

    const result = await svc.listPopularCities('RU-XX', 12);

    expect(result.items).toEqual([]);
    expect(groupBy).not.toHaveBeenCalled();
  });

  it('works without regionIso — top across the country', async () => {
    const cache = makeCache();
    const groupBy = vi.fn(async (_args: unknown) => [
      { cityId: 'c-msk', _count: { _all: 100 } },
    ]);
    const findMany = vi.fn(async () => [
      {
        id: 'c-msk',
        name: 'Москва',
        regionId: 'r-msk',
        region: { name: 'Москва', iso: 'RU-MOW' },
      },
    ]);
    const prisma = makePrisma({
      region: { findUnique: vi.fn() },
      listing: { groupBy },
      city: { findMany },
    });
    const svc = new CatalogService(prisma, cache);

    const result = await svc.listPopularCities(undefined, 12);

    expect(result.items).toHaveLength(1);
    const firstArg = groupBy.mock.calls[0]?.[0] as
      | { where: Record<string, unknown> }
      | undefined;
    expect(firstArg?.where).not.toHaveProperty('regionId');
  });
});

describe('CatalogService.listCategoryCounts', () => {
  it('returns all active categories with counts (zero-fill for missing)', async () => {
    const cache = makeCache();
    const categoryFindMany = vi.fn(async () => [
      { id: 'cat-new', slug: 'cars-new', name: 'Новые авто' },
      { id: 'cat-used', slug: 'cars-used', name: 'Авто с пробегом' },
    ]);
    const groupBy = vi.fn(async () => [
      { categoryId: 'cat-used', _count: { _all: 33 } },
    ]);
    const prisma = makePrisma({
      category: { findMany: categoryFindMany },
      listing: { groupBy },
    });
    const svc = new CatalogService(prisma, cache);

    const result = await svc.listCategoryCounts();

    expect(result.items).toEqual([
      { id: 'cat-new', slug: 'cars-new', name: 'Новые авто', listingCount: 0 },
      { id: 'cat-used', slug: 'cars-used', name: 'Авто с пробегом', listingCount: 33 },
    ]);
  });

  it('skips groupBy call when there are no active categories', async () => {
    const cache = makeCache();
    const categoryFindMany = vi.fn(async () => []);
    const groupBy = vi.fn();
    const prisma = makePrisma({
      category: { findMany: categoryFindMany },
      listing: { groupBy },
    });
    const svc = new CatalogService(prisma, cache);

    const result = await svc.listCategoryCounts();

    expect(result.items).toEqual([]);
    expect(groupBy).not.toHaveBeenCalled();
  });
});
