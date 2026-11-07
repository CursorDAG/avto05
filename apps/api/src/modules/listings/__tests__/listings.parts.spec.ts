// [track-W12] Unit-тесты ListingsService.createPartDraft и фильтры запчастей.

import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';

import type { AuthenticatedUser } from '../../../common/decorators/current-user.decorator.js';
import { ListingsService } from '../listings.service.js';

const owner: AuthenticatedUser = {
  id: 'user-1',
  email: 'owner@example.com',
  role: 'USER',
} as AuthenticatedUser;

const NOW = new Date('2026-05-11T00:00:00Z');

const partsCategory = {
  id: 'cat-parts-brakes',
  slug: 'parts/brakes',
  attributesSchema: {
    fields: [
      { name: 'condition', type: 'enum', enum: 'PartCondition', required: true },
      { name: 'originality', type: 'enum', enum: 'PartOriginality', required: false },
      { name: 'partNumber', type: 'string', maxLength: 40, required: false },
      { name: 'partBrand', type: 'string', maxLength: 64, required: false },
    ],
  },
};

const region = { id: 'region-1', name: 'Дагестан' };
const city = { id: 'city-1', name: 'Махачкала', regionId: 'region-1' };
const brandBmw = { id: 'brand-bmw' };
const modelX5 = { id: 'model-x5', brandId: 'brand-bmw' };

function buildPrisma(overrides: {
  category?: typeof partsCategory | null;
  region?: typeof region | null;
  city?: typeof city | null;
  brands?: Array<{ id: string }>;
  models?: Array<{ id: string; brandId: string }>;
  generations?: Array<{ id: string; modelId: string }>;
  shortIdTaken?: boolean;
}) {
  const listingCreate = vi.fn().mockImplementation(({ data }) =>
    Promise.resolve({
      id: 'listing-new',
      shortId: data.shortId,
      authorId: data.authorId,
      categoryId: data.categoryId,
      brandId: null,
      brandName: null,
      modelId: null,
      modelName: null,
      generationId: null,
      trimId: null,
      title: data.title,
      description: data.description,
      price: new Prisma.Decimal(data.price ?? '0'),
      currency: data.currency,
      isNegotiable: data.isNegotiable,
      isExchange: data.isExchange,
      year: null,
      mileage: null,
      vin: null,
      govPlate: null,
      bodyType: null,
      fuelType: null,
      transmission: null,
      drive: null,
      enginePower: null,
      engineVolume: null,
      color: null,
      ownersCount: null,
      hasPts: null,
      ptsType: null,
      customsCleared: true,
      condition: null,
      regionId: data.regionId,
      regionName: data.regionName,
      cityId: data.cityId,
      cityName: data.cityName,
      lat: null,
      lng: null,
      attributes: data.attributes,
      status: 'DRAFT',
      kind: data.kind,
      partCondition: data.partCondition,
      partOriginality: data.partOriginality,
      partNumber: data.partNumber,
      partBrand: data.partBrand,
      partCategorySlug: data.partCategorySlug,
      publishedAt: null,
      expiresAt: null,
      rejectReason: null,
      moderatedById: null,
      moderatedAt: null,
      viewsCount: 0,
      favoritesCount: 0,
      contactsCount: 0,
      contentHash: null,
      fraudScore: null,
      duplicateOfId: null,
      promotions: [],
      deletedAt: null,
      createdAt: NOW,
      updatedAt: NOW,
      photos: [],
    }),
  );
  const partCompatCreateMany = vi.fn().mockResolvedValue({ count: 0 });
  const partCompatFindMany = vi.fn().mockResolvedValue([]);

  const prisma = {
    category: {
      findUnique: vi
        .fn()
        .mockImplementation((arg: { where: { slug?: string } }) =>
          arg.where.slug && overrides.category
            ? Promise.resolve(overrides.category)
            : Promise.resolve(null),
        ),
    },
    region: {
      findUnique: vi.fn().mockResolvedValue(overrides.region ?? region),
    },
    city: {
      findUnique: vi.fn().mockResolvedValue(overrides.city ?? city),
    },
    brand: {
      findMany: vi.fn().mockResolvedValue(overrides.brands ?? [brandBmw]),
    },
    model: {
      findMany: vi.fn().mockResolvedValue(overrides.models ?? [modelX5]),
    },
    generation: {
      findMany: vi.fn().mockResolvedValue(overrides.generations ?? []),
    },
    listing: {
      create: listingCreate,
      findFirst: vi.fn().mockResolvedValue(null),
      findUnique: vi.fn().mockResolvedValue(overrides.shortIdTaken ? { id: 'taken' } : null),
    },
    listingPartCompat: {
      createMany: partCompatCreateMany,
      findMany: partCompatFindMany,
    },
    $transaction: vi.fn(async (fn: unknown) => {
      if (typeof fn === 'function') {
        return (fn as (tx: unknown) => Promise<unknown>)({
          listing: { create: listingCreate },
          listingPartCompat: {
            createMany: partCompatCreateMany,
            findMany: partCompatFindMany,
          },
        });
      }
      return fn;
    }),
  };

  return { prisma, listingCreate, partCompatCreateMany, partCompatFindMany };
}

function buildService(prisma: ReturnType<typeof buildPrisma>['prisma']) {
  const history = { record: vi.fn() } as unknown as ConstructorParameters<
    typeof ListingsService
  >[1];
  const events = { emit: vi.fn() } as unknown as ConstructorParameters<typeof ListingsService>[2];
  const analytics = {
    capture: vi.fn(),
    identify: vi.fn(),
    isEnabled: false,
    onModuleDestroy: vi.fn(),
  } as unknown as ConstructorParameters<typeof ListingsService>[3];
  const searchIndex = {
    emitListingChanged: vi.fn(),
    onModuleDestroy: vi.fn(),
  } as unknown as ConstructorParameters<typeof ListingsService>[4];
  const meili = {
    enabled: false,
    searchIds: vi.fn(),
  } as unknown as ConstructorParameters<typeof ListingsService>[5];
  const config = { get: vi.fn().mockResolvedValue(false) } as unknown as ConstructorParameters<
    typeof ListingsService
  >[6];
  const redis = {
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue('OK'),
    incr: vi.fn().mockResolvedValue(1),
  } as unknown as ConstructorParameters<typeof ListingsService>[7];

  return new ListingsService(
    prisma as unknown as ConstructorParameters<typeof ListingsService>[0],
    history,
    events,
    analytics,
    searchIndex,
    meili,
    config,
    redis,
  );
}

const baseInput = {
  kind: 'PART' as const,
  categoryId: partsCategory.id,
  partCategorySlug: partsCategory.slug,
  partCondition: 'USED' as const,
  partOriginality: 'AFTERMARKET' as const,
  title: 'Тормозные колодки BMW X5',
  description: 'Снято с авто, в хорошем состоянии, без износа.',
  price: '5000',
  currency: 'RUB' as const,
  isNegotiable: false,
  isExchange: false,
  customsCleared: true,
  regionId: region.id,
  cityId: city.id,
  brandId: null,
  modelId: null,
  bodyType: null,
  fuelType: null,
  transmission: null,
  drive: null,
  color: null,
  year: null,
  mileage: null,
  condition: null,
  compatibleVehicles: [{ brandId: brandBmw.id, modelId: modelX5.id }],
  attributes: { condition: 'USED', originality: 'AFTERMARKET' },
};

describe('ListingsService.createPartDraft', () => {
  it('создаёт DRAFT kind=PART + ListingPartCompat записи в одной транзакции', async () => {
    const { prisma, listingCreate, partCompatCreateMany } = buildPrisma({
      category: partsCategory,
    });
    const service = buildService(prisma);

    const result = await service.createPartDraft(owner, baseInput as never);

    expect(listingCreate).toHaveBeenCalledTimes(1);
    const createArg = listingCreate.mock.calls[0]![0] as { data: Record<string, unknown> };
    expect(createArg.data).toMatchObject({
      kind: 'PART',
      partCategorySlug: 'parts/brakes',
      partCondition: 'USED',
      partOriginality: 'AFTERMARKET',
      categoryId: 'cat-parts-brakes',
      status: 'DRAFT',
    });

    expect(partCompatCreateMany).toHaveBeenCalledTimes(1);
    const compatArg = partCompatCreateMany.mock.calls[0]![0] as {
      data: Array<Record<string, unknown>>;
    };
    expect(compatArg.data).toHaveLength(1);
    expect(compatArg.data[0]).toMatchObject({
      brandId: brandBmw.id,
      modelId: modelX5.id,
    });

    expect(result.kind).toBe('PART');
    expect(result.partCategorySlug).toBe('parts/brakes');
  });

  it('404 если категория не найдена по slug', async () => {
    const { prisma } = buildPrisma({ category: null });
    const service = buildService(prisma);
    await expect(service.createPartDraft(owner, baseInput as never)).rejects.toThrow(
      /Parts category not found/i,
    );
  });

  it('404 если slug не начинается с parts/', async () => {
    const { prisma } = buildPrisma({
      category: { ...partsCategory, slug: 'cars-used/sedan' },
    });
    const service = buildService(prisma);
    await expect(service.createPartDraft(owner, baseInput as never)).rejects.toThrow(
      /Parts category not found/i,
    );
  });

  it('422 если обязательный condition не передан ни top-level, ни в attributes', async () => {
    const { prisma } = buildPrisma({ category: partsCategory });
    const service = buildService(prisma);
    const badInput = { ...baseInput, partCondition: undefined, attributes: {} };
    await expect(service.createPartDraft(owner, badInput as never)).rejects.toThrow();
  });

  it('top-level condition/originality/partNumber проходят attributesSchema', async () => {
    const { prisma, listingCreate } = buildPrisma({ category: partsCategory });
    const service = buildService(prisma);
    const input = {
      ...baseInput,
      attributes: {},
      partNumber: '0446533450',
      partBrand: 'Toyota',
    };
    const result = await service.createPartDraft(owner, input as never);

    expect(result.partNumber).toBe('0446533450');
    const createArg = listingCreate.mock.calls[0]![0] as { data: Record<string, unknown> };
    expect(createArg.data.attributes).toMatchObject({
      condition: 'USED',
      partNumber: '0446533450',
      partBrand: 'Toyota',
    });
  });

  it('404 если brandId в compatibleVehicles не существует', async () => {
    const { prisma } = buildPrisma({
      category: partsCategory,
      brands: [], // brand не найден
    });
    const service = buildService(prisma);
    await expect(service.createPartDraft(owner, baseInput as never)).rejects.toThrow(
      /Brand not found/i,
    );
  });

  it('conflict если model не принадлежит указанному brand', async () => {
    const { prisma } = buildPrisma({
      category: partsCategory,
      brands: [brandBmw],
      models: [{ id: modelX5.id, brandId: 'brand-other' }],
    });
    const service = buildService(prisma);
    await expect(service.createPartDraft(owner, baseInput as never)).rejects.toThrow(
      /does not belong to brand/i,
    );
  });

  it('конфликт если city не из указанного region', async () => {
    const { prisma } = buildPrisma({
      category: partsCategory,
      city: { ...city, regionId: 'region-other' },
    });
    const service = buildService(prisma);
    await expect(service.createPartDraft(owner, baseInput as never)).rejects.toThrow(
      /City does not belong/i,
    );
  });
});

describe('ListingsService.listPublic — фильтры запчастей (track-W12)', () => {
  function buildPrismaForList(rows: unknown[] = []) {
    const findMany = vi.fn().mockResolvedValue(rows);
    return {
      prisma: {
        listing: { findMany, findFirst: vi.fn(), update: vi.fn() },
        priceHistory: { create: vi.fn(), findMany: vi.fn() },
        $transaction: vi.fn(),
      } as unknown as ConstructorParameters<typeof ListingsService>[0],
      findMany,
    };
  }

  it('kind=PART фильтрует where.kind', async () => {
    const { prisma, findMany } = buildPrismaForList();
    const service = buildService(prisma as never);
    await service.listPublic({ kind: 'PART', limit: 10 } as never);
    const args = findMany.mock.calls[0]![0] as { where: Record<string, unknown> };
    expect(args.where).toMatchObject({ kind: 'PART' });
  });

  it('partCategorySlug + partCondition фильтруются точно', async () => {
    const { prisma, findMany } = buildPrismaForList();
    const service = buildService(prisma as never);
    await service.listPublic({
      kind: 'PART',
      partCategorySlug: 'parts/brakes',
      partCondition: 'USED',
      limit: 10,
    } as never);
    const args = findMany.mock.calls[0]![0] as { where: Record<string, unknown> };
    expect(args.where).toMatchObject({
      kind: 'PART',
      partCategorySlug: 'parts/brakes',
      partCondition: 'USED',
    });
  });

  it('compatibleBrandId/compatibleModelId → where.partCompat = { some: ... }', async () => {
    const { prisma, findMany } = buildPrismaForList();
    const service = buildService(prisma as never);
    await service.listPublic({
      kind: 'PART',
      compatibleBrandId: 'brand-bmw',
      compatibleModelId: 'model-x5',
      limit: 10,
    } as never);
    const args = findMany.mock.calls[0]![0] as { where: Record<string, unknown> };
    expect(args.where.partCompat).toEqual({
      some: { brandId: 'brand-bmw', modelId: 'model-x5' },
    });
  });

  it('back-compat: без kind — фильтр не накладывается, выдача всех типов', async () => {
    const { prisma, findMany } = buildPrismaForList();
    const service = buildService(prisma as never);
    await service.listPublic({ limit: 10 } as never);
    const args = findMany.mock.calls[0]![0] as { where: Record<string, unknown> };
    expect(args.where).not.toHaveProperty('kind');
  });
});
