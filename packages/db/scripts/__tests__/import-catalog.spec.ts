// Идемпотентность импорта проверяем через мок Prisma: первый запуск создаёт,
// второй — обновляет, без ошибок и без дублей.

import { describe, expect, it, vi } from 'vitest';

import { importCatalog } from '../import-catalog.js';
import type { CatalogDataset } from '../validate-catalog.js';

function fixture(): CatalogDataset {
  return {
    brands: [
      {
        slug: 'lada',
        name_ru: 'LADA',
        name_en: 'Lada',
        country: 'RU',
        source_url: 'https://en.wikipedia.org/wiki/Lada',
      },
    ],
    models: [
      {
        brand_slug: 'lada',
        slug: 'granta',
        name: 'Granta',
        body_types_csv: 'SEDAN',
        year_start: '2011',
        year_end: '',
        source_url: 'https://en.wikipedia.org/wiki/Lada_Granta',
      },
    ],
    generations: [
      {
        brand_slug: 'lada',
        model_slug: 'granta',
        name: 'Mk1',
        year_start: '2011',
        year_end: '2018',
        is_current: 'false',
        source_url: 'https://en.wikipedia.org/wiki/Lada_Granta',
      },
    ],
    regions: [
      {
        iso: 'RU-DA',
        name: 'Республика Дагестан',
        priority_weight: '1',
        source_url: 'https://en.wikipedia.org/wiki/Dagestan',
      },
    ],
    cities: [
      {
        region_iso: 'RU-DA',
        name: 'Махачкала',
        lat: '42.9831',
        lng: '47.5045',
        type: 'CITY',
        population: '604266',
        popular: 'true',
        source_url: 'https://en.wikipedia.org/wiki/Makhachkala',
      },
    ],
    priority: [{ brand: 'lada', model: 'granta' }],
  };
}

interface MockState {
  brands: Map<string, { id: string; slug: string }>;
  models: Map<string, { id: string; brandId: string; slug: string }>;
  generations: { id: string; modelId: string; name: string }[];
  regions: Map<string, { id: string; iso: string }>;
  cities: { id: string; regionId: string; name: string }[];
}

function makePrismaMock() {
  const state: MockState = {
    brands: new Map(),
    models: new Map(),
    generations: [],
    regions: new Map(),
    cities: [],
  };
  let idSeq = 0;
  const nextId = (): string => `id_${++idSeq}`;

  const brand = {
    findUnique: vi.fn(async ({ where }: { where: { slug: string } }) => {
      const b = state.brands.get(where.slug);
      return b ? { id: b.id } : null;
    }),
    upsert: vi.fn(async ({ where, create }: { where: { slug: string }; create: { slug: string } }) => {
      const existing = state.brands.get(where.slug);
      if (existing) return { id: existing.id };
      const id = nextId();
      state.brands.set(create.slug, { id, slug: create.slug });
      return { id };
    }),
  };

  const model = {
    findUnique: vi.fn(
      async ({ where }: { where: { brandId_slug: { brandId: string; slug: string } } }) => {
        const key = `${where.brandId_slug.brandId}/${where.brandId_slug.slug}`;
        const m = state.models.get(key);
        return m ? { id: m.id } : null;
      },
    ),
    upsert: vi.fn(
      async ({
        where,
        create,
      }: {
        where: { brandId_slug: { brandId: string; slug: string } };
        create: { brandId: string; slug: string };
      }) => {
        const key = `${where.brandId_slug.brandId}/${where.brandId_slug.slug}`;
        const existing = state.models.get(key);
        if (existing) return { id: existing.id };
        const id = nextId();
        state.models.set(key, { id, brandId: create.brandId, slug: create.slug });
        return { id };
      },
    ),
  };

  const generation = {
    findFirst: vi.fn(async ({ where }: { where: { modelId: string; name: string } }) => {
      const g = state.generations.find((x) => x.modelId === where.modelId && x.name === where.name);
      return g ? { id: g.id } : null;
    }),
    create: vi.fn(
      async ({ data }: { data: { modelId: string; name: string } }) => {
        const id = nextId();
        state.generations.push({ id, modelId: data.modelId, name: data.name });
        return { id };
      },
    ),
    update: vi.fn(async ({ where }: { where: { id: string } }) => ({ id: where.id })),
  };

  const region = {
    findUnique: vi.fn(async ({ where }: { where: { iso: string } }) => {
      const r = state.regions.get(where.iso);
      return r ? { id: r.id } : null;
    }),
    upsert: vi.fn(async ({ where, create }: { where: { iso: string }; create: { iso: string } }) => {
      const existing = state.regions.get(where.iso);
      if (existing) return { id: existing.id };
      const id = nextId();
      state.regions.set(create.iso, { id, iso: create.iso });
      return { id };
    }),
  };

  const city = {
    findFirst: vi.fn(async ({ where }: { where: { regionId: string; name: string } }) => {
      const c = state.cities.find((x) => x.regionId === where.regionId && x.name === where.name);
      return c ? { id: c.id } : null;
    }),
    create: vi.fn(async ({ data }: { data: { regionId: string; name: string } }) => {
      const id = nextId();
      state.cities.push({ id, regionId: data.regionId, name: data.name });
      return { id };
    }),
    update: vi.fn(async ({ where }: { where: { id: string } }) => ({ id: where.id })),
  };

  return {
    prisma: { brand, model, generation, region, city } as unknown as Parameters<typeof importCatalog>[0],
    state,
    spies: { brand, model, generation, region, city },
  };
}

describe('importCatalog', () => {
  it('creates entries on first run', async () => {
    const { prisma, state } = makePrismaMock();
    const summary = await importCatalog(prisma, fixture());
    expect(summary.brands.created).toBe(1);
    expect(summary.brands.updated).toBe(0);
    expect(summary.models.created).toBe(1);
    expect(summary.generations.created).toBe(1);
    expect(summary.regions.created).toBe(1);
    expect(summary.cities.created).toBe(1);
    expect(state.brands.size).toBe(1);
    expect(state.models.size).toBe(1);
    expect(state.generations).toHaveLength(1);
    expect(state.regions.size).toBe(1);
    expect(state.cities).toHaveLength(1);
  });

  it('second run updates without duplicating rows', async () => {
    const { prisma, state } = makePrismaMock();
    await importCatalog(prisma, fixture());
    const summary2 = await importCatalog(prisma, fixture());
    expect(summary2.brands.updated).toBe(1);
    expect(summary2.brands.created).toBe(0);
    expect(summary2.models.updated).toBe(1);
    expect(summary2.generations.updated).toBe(1);
    expect(summary2.regions.updated).toBe(1);
    expect(summary2.cities.updated).toBe(1);
    expect(state.brands.size).toBe(1);
    expect(state.models.size).toBe(1);
    expect(state.generations).toHaveLength(1);
    expect(state.regions.size).toBe(1);
    expect(state.cities).toHaveLength(1);
  });

  it('throws when dataset has validation issues', async () => {
    const { prisma } = makePrismaMock();
    const bad = fixture();
    bad.brands[0]!.source_url = 'not-a-url';
    await expect(importCatalog(prisma, bad)).rejects.toThrow(/validation issue/);
  });
});
