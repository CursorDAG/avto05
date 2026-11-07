// [track-V4] Unit-тест на listPublic: фильтры Prisma, сортировки, Meili-ветка,
// graceful fallback на ошибке Meili.

import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';

import { ListingsService } from '../listings.service.js';

const NOW = new Date('2026-04-01T00:00:00Z');

const baseListing = {
  id: 'listing-1',
  shortId: 'abc123',
  authorId: 'u-1',
  categoryId: 'cat-1',
  title: 'BMW X5 2020',
  description: 'test',
  price: new Prisma.Decimal('1500000.00'),
  currency: 'RUB',
  isNegotiable: false,
  isExchange: false,
  brandId: 'brand-bmw',
  brandName: 'BMW',
  modelId: 'model-x5',
  modelName: 'X5',
  generationId: null,
  trimId: null,
  year: 2020,
  mileage: 80000,
  vin: null,
  govPlate: null,
  bodyType: 'SUV',
  fuelType: 'PETROL',
  transmission: 'AT',
  drive: 'AWD',
  enginePower: 300,
  engineVolume: null,
  color: 'black',
  ownersCount: 1,
  hasPts: true,
  ptsType: 'ORIGINAL',
  customsCleared: true,
  condition: 'USED',
  regionId: 'region-1',
  regionName: 'Дагестан',
  cityId: 'city-1',
  cityName: 'Махачкала',
  lat: null,
  lng: null,
  attributes: {},
  status: 'PUBLISHED',
  publishedAt: NOW,
  expiresAt: null,
  rejectReason: null,
  viewsCount: 0,
  favoritesCount: 0,
  contactsCount: 0,
  promotions: [],
  deletedAt: null,
  createdAt: NOW,
  updatedAt: NOW,
  photos: [],
};

function buildService(
  opts: {
    rows?: unknown[];
    meiliEnabled?: boolean;
    meiliResult?: { ids: string[]; totalHits: number };
    meiliError?: Error;
  } = {},
) {
  const findMany = vi.fn().mockResolvedValue(opts.rows ?? []);
  const prisma = {
    listing: { findMany, findFirst: vi.fn(), update: vi.fn() },
    priceHistory: { create: vi.fn(), findMany: vi.fn() },
    $transaction: vi.fn(),
  } as unknown as ConstructorParameters<typeof ListingsService>[0];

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

  const meiliSearchIds =
    vi.fn<
      (params: {
        q?: string;
        filter?: string[];
        sort?: string[];
        limit: number;
        offset: number;
      }) => Promise<{ ids: string[]; totalHits: number }>
    >();
  if (opts.meiliError) meiliSearchIds.mockRejectedValue(opts.meiliError);
  else meiliSearchIds.mockResolvedValue(opts.meiliResult ?? { ids: [], totalHits: 0 });

  const meili = {
    enabled: opts.meiliEnabled ?? false,
    searchIds: meiliSearchIds,
  } as unknown as ConstructorParameters<typeof ListingsService>[5];

  const config = { get: vi.fn().mockResolvedValue(false) } as unknown as ConstructorParameters<
    typeof ListingsService
  >[6];
  const redis = {
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue('OK'),
    incr: vi.fn().mockResolvedValue(1),
  } as unknown as ConstructorParameters<typeof ListingsService>[7];

  const service = new ListingsService(
    prisma,
    history,
    events,
    analytics,
    searchIndex,
    meili,
    config,
    redis,
  );
  return { service, findMany, meiliSearchIds };
}

describe('ListingsService.listPublic — Prisma branch (no q)', () => {
  it('применяет базовый фильтр PUBLISHED/deletedAt null и дефолтную сортировку DATE_DESC', async () => {
    const { service, findMany } = buildService({ rows: [baseListing] });

    const res = await service.listPublic({ limit: 20 } as never);

    expect(findMany).toHaveBeenCalledTimes(1);
    const args = findMany.mock.calls[0]![0] as {
      where: Record<string, unknown>;
      orderBy: Array<Record<string, string>>;
      take: number;
    };
    expect(args.where).toMatchObject({ status: 'PUBLISHED', deletedAt: null });
    expect(args.orderBy).toEqual([{ publishedAt: 'desc' }, { id: 'desc' }]);
    expect(args.take).toBe(21);
    expect(res.items).toHaveLength(1);
    expect(res.items[0]!.id).toBe('listing-1');
    expect(res.page).toEqual({ nextCursor: null, limit: 20 });
  });

  it('фильтр по brandId/modelId/цене/году/fuelType', async () => {
    const { service, findMany } = buildService({ rows: [] });

    await service.listPublic({
      brandId: 'brand-bmw',
      modelId: 'model-x5',
      priceFrom: 100000,
      priceTo: 500000,
      yearFrom: 2015,
      yearTo: 2021,
      fuelType: ['PETROL'],
      limit: 5,
    } as never);

    const args = findMany.mock.calls[0]![0] as { where: Record<string, unknown> };
    expect(args.where).toMatchObject({
      brandId: 'brand-bmw',
      modelId: 'model-x5',
      price: { gte: 100000, lte: 500000 },
      year: { gte: 2015, lte: 2021 },
      fuelType: { in: ['PETROL'] },
    });
  });

  it('сортировка PRICE_ASC → orderBy price asc + id desc', async () => {
    const { service, findMany } = buildService({ rows: [] });
    await service.listPublic({ sort: 'PRICE_ASC', limit: 10 } as never);
    const args = findMany.mock.calls[0]![0] as { orderBy: Array<Record<string, string>> };
    expect(args.orderBy).toEqual([{ price: 'asc' }, { id: 'desc' }]);
  });

  it('free-text без Meili → ILIKE по title/description + brandName/modelName, оба варианта записи', async () => {
    const { service, findMany } = buildService({ rows: [], meiliEnabled: false });
    await service.listPublic({ q: 'BMW', limit: 10 } as never);
    const args = findMany.mock.calls[0]![0] as { where: { OR?: unknown[] } };
    expect(Array.isArray(args.where.OR)).toBe(true);
    // [smart-search] Ищем и как ввели ('BMW'), и в нормализованном виде ('bmw'),
    // причём не только в title/description, но и в названиях марки и модели.
    expect(args.where.OR).toEqual([
      { title: { contains: 'BMW', mode: 'insensitive' } },
      { description: { contains: 'BMW', mode: 'insensitive' } },
      { brandName: { contains: 'BMW', mode: 'insensitive' } },
      { modelName: { contains: 'BMW', mode: 'insensitive' } },
      { title: { contains: 'bmw', mode: 'insensitive' } },
      { description: { contains: 'bmw', mode: 'insensitive' } },
      { brandName: { contains: 'bmw', mode: 'insensitive' } },
      { modelName: { contains: 'bmw', mode: 'insensitive' } },
    ]);
  });

  it('limit > 50 клампается до 50', async () => {
    const { service, findMany } = buildService({ rows: [] });
    const res = await service.listPublic({ limit: 200 } as never);
    expect(res.page.limit).toBe(50);
    const args = findMany.mock.calls[0]![0] as { take: number };
    expect(args.take).toBe(51);
  });

  it('rows.length > limit → nextCursor = id последнего элемента', async () => {
    const rows = [
      { ...baseListing, id: 'l-1' },
      { ...baseListing, id: 'l-2' },
      { ...baseListing, id: 'l-3' },
    ];
    const { service } = buildService({ rows });
    const res = await service.listPublic({ limit: 2 } as never);
    expect(res.items).toHaveLength(2);
    expect(res.page.nextCursor).toBe('l-2');
  });

  it('onlyWithPhoto → photos: { some: {} }', async () => {
    const { service, findMany } = buildService({ rows: [] });
    await service.listPublic({ onlyWithPhoto: true, limit: 5 } as never);
    const args = findMany.mock.calls[0]![0] as { where: Record<string, unknown> };
    expect(args.where).toMatchObject({ photos: { some: {} } });
  });
});

describe('ListingsService.listPublic — Meili branch', () => {
  it('при q + meili.enabled использует searchIds, подтягивает Prisma-листинги по ids и сохраняет порядок', async () => {
    const rows = [
      { ...baseListing, id: 'l-a' },
      { ...baseListing, id: 'l-b' },
    ];
    const { service, findMany, meiliSearchIds } = buildService({
      rows,
      meiliEnabled: true,
      meiliResult: { ids: ['l-b', 'l-a'], totalHits: 2 },
    });

    const res = await service.listPublic({ q: 'BMW', limit: 20 } as never);

    expect(meiliSearchIds).toHaveBeenCalledTimes(1);
    const params = meiliSearchIds.mock.calls[0]![0];
    expect(params.q).toBe('BMW');
    expect(params.offset).toBe(0);
    expect(params.limit).toBe(20);
    expect(params.filter).toContain('status = "PUBLISHED"');

    expect(findMany).toHaveBeenCalledTimes(1);
    expect(res.items.map((i) => i.id)).toEqual(['l-b', 'l-a']);
    expect(res.page.nextCursor).toBeNull();
  });

  it('при Meili totalHits > limit → nextCursor = "meili:<offset>"', async () => {
    const rows = [{ ...baseListing, id: 'l-a' }];
    const { service } = buildService({
      rows,
      meiliEnabled: true,
      meiliResult: { ids: ['l-a'], totalHits: 10 },
    });
    const res = await service.listPublic({ q: 'BMW', limit: 1 } as never);
    expect(res.page.nextCursor).toBe('meili:1');
  });

  it('на ошибке Meili делает graceful fallback в Prisma (не падает)', async () => {
    const { service, findMany, meiliSearchIds } = buildService({
      rows: [baseListing],
      meiliEnabled: true,
      meiliError: new Error('connection refused'),
    });

    const res = await service.listPublic({ q: 'BMW', limit: 10 } as never);

    expect(meiliSearchIds).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(res.items).toHaveLength(1);
  });
});
