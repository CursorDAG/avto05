import { NotFoundException } from '@nestjs/common';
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

describe('CatalogService.listBrands', () => {
  it('returns items + ETag and writes to cache on miss', async () => {
    const cache = makeCache();
    const findMany = vi.fn(async () => [
      { id: 'b1', slug: 'lada', name: 'LADA', logoUrl: null, popular: true, sortOrder: 0 },
      { id: 'b2', slug: 'toyota', name: 'Toyota', logoUrl: null, popular: true, sortOrder: 1 },
    ]);
    const prisma = makePrisma({ brand: { findMany } });
    const svc = new CatalogService(prisma, cache);

    const result = await svc.listBrands();

    expect(result.items).toHaveLength(2);
    expect(result.items[0]?.slug).toBe('lada');
    expect(result.etag).toMatch(/^W\/".+"$/);
    expect(cache.set).toHaveBeenCalledOnce();
    expect(findMany).toHaveBeenCalledOnce();
  });

  it('serves from cache without hitting DB on hit', async () => {
    const cached = {
      items: [{ id: 'b1', slug: 'lada', name: 'LADA', logoUrl: null, popular: true, sortOrder: 0 }],
      etag: 'W/"deadbeef"',
    };
    const cache = makeCache({ 'catalog:brands:v2:RU-DA': cached });
    const findMany = vi.fn();
    const prisma = makePrisma({ brand: { findMany } });
    const svc = new CatalogService(prisma, cache);

    const result = await svc.listBrands();

    expect(result).toEqual(cached);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('ставит китайские марки выше для Дагестана', async () => {
    const cache = makeCache();
    const findMany = vi.fn(async () => [
      { id: 'b1', slug: 'lada', name: 'LADA', logoUrl: null, popular: true, sortOrder: 0 },
      { id: 'b2', slug: 'changan', name: 'Changan', logoUrl: null, popular: true, sortOrder: 44 },
      { id: 'b3', slug: 'chery', name: 'Chery', logoUrl: null, popular: true, sortOrder: 41 },
      { id: 'b4', slug: 'toyota', name: 'Toyota', logoUrl: null, popular: true, sortOrder: 5 },
    ]);
    const svc = new CatalogService(makePrisma({ brand: { findMany } }), cache);

    const result = await svc.listBrands('RU-DA');

    expect(result.items.map((b) => b.slug)).toEqual(['changan', 'chery', 'lada', 'toyota']);
  });

  it('не меняет порядок для других регионов', async () => {
    const cache = makeCache();
    const findMany = vi.fn(async () => [
      { id: 'b1', slug: 'lada', name: 'LADA', logoUrl: null, popular: true, sortOrder: 0 },
      { id: 'b2', slug: 'changan', name: 'Changan', logoUrl: null, popular: true, sortOrder: 44 },
    ]);
    const svc = new CatalogService(makePrisma({ brand: { findMany } }), cache);

    const result = await svc.listBrands('RU-MOW');

    expect(result.items.map((b) => b.slug)).toEqual(['lada', 'changan']);
  });
});

describe('CatalogService.listModels', () => {
  it('throws NotFoundException when brand is missing', async () => {
    const cache = makeCache();
    const prisma = makePrisma({
      brand: { findUnique: vi.fn(async () => null) },
      model: { findMany: vi.fn() },
    });
    const svc = new CatalogService(prisma, cache);

    await expect(svc.listModels('missing')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('CatalogService.suggest', () => {
  function makeSuggestPrisma() {
    return makePrisma({
      brand: {
        findMany: vi.fn(async () => [
          { id: 'b-lada', name: 'LADA (ВАЗ)', popular: true },
          { id: 'b-toyota', name: 'Toyota', popular: true },
        ]),
      },
      model: {
        findMany: vi.fn(async () => [
          { id: 'm-vesta', name: 'Vesta', brand: { name: 'LADA (ВАЗ)' } },
          { id: 'm-camry', name: 'Camry', brand: { name: 'Toyota' } },
        ]),
      },
      city: {
        findMany: vi.fn(async () => [
          { id: 'c-mk', name: 'Махачкала', popular: true, region: { name: 'Дагестан' } },
        ]),
      },
    });
  }

  it('returns empty list for empty query without DB calls', async () => {
    const cache = makeCache();
    const prisma = makeSuggestPrisma();
    const svc = new CatalogService(prisma, cache);

    const result = await svc.suggest('   ', undefined);

    expect(result.items).toEqual([]);
    expect(prisma.brand.findMany).not.toHaveBeenCalled();
  });

  it('finds «Vesta» by Russian query «веста»', async () => {
    const svc = new CatalogService(makeSuggestPrisma(), makeCache());

    const result = await svc.suggest('веста', undefined);

    expect(result.items[0]?.type).toBe('MODEL');
    expect(result.items[0]?.label).toBe('LADA (ВАЗ) Vesta');
  });

  it('filters by requested types', async () => {
    const svc = new CatalogService(makeSuggestPrisma(), makeCache());

    const result = await svc.suggest('toyota', ['BRAND']);

    expect(result.items.every((i) => i.type === 'BRAND')).toBe(true);
  });

  it('produces stable ETag for the same input', async () => {
    const a = await new CatalogService(makeSuggestPrisma(), makeCache()).suggest(
      'веста',
      undefined,
    );
    const b = await new CatalogService(makeSuggestPrisma(), makeCache()).suggest(
      'веста',
      undefined,
    );

    expect(a.etag).toBe(b.etag);
    expect(a.items).toEqual(b.items);
  });
});
