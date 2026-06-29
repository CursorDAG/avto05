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
    const cache = makeCache({ 'catalog:brands:v1': cached });
    const findMany = vi.fn();
    const prisma = makePrisma({ brand: { findMany } });
    const svc = new CatalogService(prisma, cache);

    const result = await svc.listBrands();

    expect(result).toEqual(cached);
    expect(findMany).not.toHaveBeenCalled();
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
  it('returns empty list for empty query without DB calls', async () => {
    const cache = makeCache();
    const queryRaw = vi.fn();
    const prisma = makePrisma({ $queryRaw: queryRaw });
    const svc = new CatalogService(prisma, cache);

    const result = await svc.suggest('   ', undefined);

    expect(result.items).toEqual([]);
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it('produces stable ETag for same input set', async () => {
    const items = [{ id: 'b1', name: 'LADA' }];
    const cache = makeCache();
    const prisma = makePrisma({
      $queryRaw: vi.fn(async () => items),
    });
    const svc = new CatalogService(prisma, cache);

    const a = await svc.suggest('lad', ['BRAND']);
    const cacheClone = makeCache();
    const svc2 = new CatalogService(
      makePrisma({ $queryRaw: vi.fn(async () => items) }),
      cacheClone,
    );
    const b = await svc2.suggest('lad', ['BRAND']);

    expect(a.etag).toBe(b.etag);
    expect(a.items[0]?.label).toBe('LADA');
    expect(a.items[0]?.type).toBe('BRAND');
  });
});
