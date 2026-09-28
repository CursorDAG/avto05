import { HttpException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';

import type { AuthenticatedUser } from '../../../common/decorators/current-user.decorator.js';
import { ListingsService } from '../listings.service.js';

interface PriceHistoryCall {
  listingId: string;
  oldPrice: Prisma.Decimal | string;
  newPrice: Prisma.Decimal | string;
  currency: string;
  changedAt?: Date;
}

const owner: AuthenticatedUser = {
  id: 'user-1',
  email: 'owner@example.com',
  role: 'USER',
} as AuthenticatedUser;

const NOW = new Date('2026-04-01T00:00:00Z');

const basePublishedListing = {
  id: 'listing-1',
  shortId: 'abc123',
  authorId: owner.id,
  categoryId: 'cat-1',
  title: 'Toyota Camry 2020',
  description: 'test',
  price: new Prisma.Decimal('1000000.00'),
  currency: 'RUB',
  isNegotiable: false,
  isExchange: false,
  brandId: 'brand-1',
  brandName: 'Toyota',
  modelId: 'model-1',
  modelName: 'Camry',
  generationId: null,
  trimId: null,
  year: 2020,
  mileage: 50000,
  vin: null,
  govPlate: null,
  bodyType: 'SEDAN',
  fuelType: 'PETROL',
  transmission: 'AT',
  drive: 'FRONT',
  enginePower: 180,
  engineVolume: new Prisma.Decimal('2.5'),
  color: 'white',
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
  promotionType: null,
  promotedUntil: null,
  deletedAt: null,
  createdAt: NOW,
  updatedAt: NOW,
  photos: [] as unknown[],
};

function buildService(overrides?: {
  priceHistoryRows?: Array<{
    newPrice: Prisma.Decimal;
    currency: string;
    changedAt: Date;
  }>;
  listing?: typeof basePublishedListing;
}) {
  const priceHistoryCreate = vi.fn<(args: { data: PriceHistoryCall }) => Promise<unknown>>()
    .mockResolvedValue(undefined);
  const listingUpdate = vi.fn();
  const listingHistoryRecord = vi.fn();
  const listingFindFirst = vi.fn().mockResolvedValue(
    overrides?.listing ?? basePublishedListing,
  );
  const priceHistoryFindMany = vi
    .fn()
    .mockResolvedValue(overrides?.priceHistoryRows ?? []);

  const regionFindUnique = vi.fn();
  const prisma = {
    listing: {
      findFirst: listingFindFirst,
      update: listingUpdate,
    },
    priceHistory: {
      create: priceHistoryCreate,
      findMany: priceHistoryFindMany,
    },
    verifiedPhone: {
      count: vi.fn().mockResolvedValue(1),
    },
    category: {
      findUnique: vi.fn().mockResolvedValue({ id: 'cat-1' }),
    },
    region: {
      findUnique: regionFindUnique,
    },
    $transaction: vi.fn(async (fn: unknown) => {
      if (typeof fn === 'function') {
        return (fn as (tx: unknown) => Promise<unknown>)({
          listing: { update: listingUpdate },
          priceHistory: { create: priceHistoryCreate },
        });
      }
      return fn;
    }),
  } as unknown as ConstructorParameters<typeof ListingsService>[0];

  const history = {
    record: listingHistoryRecord,
  } as unknown as ConstructorParameters<typeof ListingsService>[1];

  const events = {
    emit: vi.fn(),
  } as unknown as ConstructorParameters<typeof ListingsService>[2];

  const analyticsCapture = vi.fn();
  const analytics = {
    capture: analyticsCapture,
    identify: vi.fn(),
    isEnabled: false,
    onModuleDestroy: vi.fn(),
  } as unknown as ConstructorParameters<typeof ListingsService>[3];

  const searchIndexEmit = vi.fn().mockResolvedValue(undefined);
  const searchIndex = {
    emitListingChanged: searchIndexEmit,
    onModuleDestroy: vi.fn(),
  } as unknown as ConstructorParameters<typeof ListingsService>[4];

  const meiliSearchIds = vi.fn();
  const meili = {
    enabled: false,
    searchIds: meiliSearchIds,
  } as unknown as ConstructorParameters<typeof ListingsService>[5];

  const configGet = vi.fn().mockResolvedValue(false);
  const config = {
    get: configGet,
  } as unknown as ConstructorParameters<typeof ListingsService>[6];

  const service = new ListingsService(prisma, history, events, analytics, searchIndex, meili, config);

  return {
    service,
    priceHistoryCreate,
    listingUpdate,
    listingHistoryRecord,
    priceHistoryFindMany,
    analyticsCapture,
    searchIndexEmit,
    meiliSearchIds,
    configGet,
    regionFindUnique,
  };
}

describe('ListingsService — price history', () => {
  it('пишет в PriceHistory И ListingHistory при изменении цены опубликованного листинга', async () => {
    const { service, priceHistoryCreate, listingHistoryRecord, listingUpdate } =
      buildService();

    listingUpdate.mockResolvedValueOnce({
      ...basePublishedListing,
      price: new Prisma.Decimal('900000.00'),
      photos: [],
    });

    await service.update(owner, 'listing-1', { price: '900000' } as never);

    const priceChangedCalls = listingHistoryRecord.mock.calls.filter(
      ([payload]) => payload?.action === 'PRICE_CHANGED',
    );
    expect(priceChangedCalls).toHaveLength(1);

    expect(priceHistoryCreate).toHaveBeenCalledTimes(1);
    const arg = priceHistoryCreate.mock.calls[0]![0] as { data: PriceHistoryCall };
    expect(arg.data.listingId).toBe('listing-1');
    expect(arg.data.oldPrice.toString()).toBe('1000000');
    expect(arg.data.newPrice.toString()).toBe('900000');
    expect(arg.data.currency).toBe('RUB');
  });

  it('не пишет в PriceHistory при сохранении цены без изменений', async () => {
    const { service, priceHistoryCreate, listingUpdate } = buildService();

    listingUpdate.mockResolvedValueOnce({
      ...basePublishedListing,
      photos: [],
    });

    await service.update(owner, 'listing-1', { price: '1000000' } as never);

    expect(priceHistoryCreate).not.toHaveBeenCalled();
  });

  it('не пишет в PriceHistory если статус не PUBLISHED', async () => {
    const draft = { ...basePublishedListing, status: 'DRAFT' };
    const { service, priceHistoryCreate, listingUpdate } = buildService({
      listing: draft,
    });

    listingUpdate.mockResolvedValueOnce({
      ...draft,
      price: new Prisma.Decimal('800000.00'),
      photos: [],
    });

    await service.update(owner, 'listing-1', { price: '800000' } as never);

    expect(priceHistoryCreate).not.toHaveBeenCalled();
  });

  it('getPriceHistory читает из priceHistory desc по changedAt', async () => {
    const t1 = new Date('2026-01-01T10:00:00Z');
    const t2 = new Date('2026-02-01T10:00:00Z');
    const { service, priceHistoryFindMany } = buildService({
      priceHistoryRows: [
        { newPrice: new Prisma.Decimal('900000'), currency: 'RUB', changedAt: t2 },
        { newPrice: new Prisma.Decimal('1000000'), currency: 'RUB', changedAt: t1 },
      ],
    });

    const result = await service.getPriceHistory('listing-1', owner);

    expect(priceHistoryFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { listingId: 'listing-1' },
        orderBy: { changedAt: 'desc' },
      }),
    );
    expect(result).toEqual([
      { price: '900000', currency: 'RUB', changedAt: t2.toISOString() },
      { price: '1000000', currency: 'RUB', changedAt: t1.toISOString() },
    ]);
  });
});

describe('ListingsService — analytics', () => {
  it('markSold эмитит listing.sold с brand/region/priceRubles', async () => {
    const { service, listingUpdate, analyticsCapture } = buildService();
    listingUpdate.mockResolvedValueOnce({
      ...basePublishedListing,
      status: 'SOLD',
      photos: [],
    });

    await service.markSold(owner, 'listing-1');

    expect(analyticsCapture).toHaveBeenCalledWith({
      distinctId: owner.id,
      event: 'listing.sold',
      properties: {
        listingId: 'listing-1',
        userId: owner.id,
        brand: 'Toyota',
        region: 'Дагестан',
        priceRubles: 1000000,
      },
    });
  });
});

describe('ListingsService — search index reindex events (track-D-phase4)', () => {
  it('update PUBLISHED листинга с изменением индексируемого поля → emit upsert', async () => {
    const { service, listingUpdate, searchIndexEmit } = buildService();
    listingUpdate.mockResolvedValueOnce({
      ...basePublishedListing,
      title: 'Toyota Camry 2020 премиум',
      photos: [],
    });

    await service.update(owner, 'listing-1', { title: 'Toyota Camry 2020 премиум' } as never);

    expect(searchIndexEmit).toHaveBeenCalledTimes(1);
    expect(searchIndexEmit).toHaveBeenCalledWith('listing-1', 'upsert');
  });

  it('update PUBLISHED листинга без изменений индексируемых полей → emit не делаем', async () => {
    const { service, listingUpdate, searchIndexEmit } = buildService();
    listingUpdate.mockResolvedValueOnce({
      ...basePublishedListing,
      color: 'red',
      photos: [],
    });

    await service.update(owner, 'listing-1', { color: 'red' } as never);

    expect(searchIndexEmit).not.toHaveBeenCalled();
  });

  it('update DRAFT листинга (не PUBLISHED) → emit не делаем даже если поля индексируемые', async () => {
    const draft = { ...basePublishedListing, status: 'DRAFT' };
    const { service, listingUpdate, searchIndexEmit } = buildService({ listing: draft });
    listingUpdate.mockResolvedValueOnce({
      ...draft,
      price: new Prisma.Decimal('800000.00'),
      photos: [],
    });

    await service.update(owner, 'listing-1', { price: '800000' } as never);

    expect(searchIndexEmit).not.toHaveBeenCalled();
  });

  it('archive PUBLISHED → emit delete', async () => {
    const { service, listingUpdate, searchIndexEmit } = buildService();
    listingUpdate.mockResolvedValueOnce({
      ...basePublishedListing,
      status: 'ARCHIVED',
      photos: [],
    });

    await service.archive(owner, 'listing-1');

    expect(searchIndexEmit).toHaveBeenCalledTimes(1);
    expect(searchIndexEmit).toHaveBeenCalledWith('listing-1', 'delete');
  });

  it('markSold PUBLISHED → emit delete', async () => {
    const { service, listingUpdate, searchIndexEmit } = buildService();
    listingUpdate.mockResolvedValueOnce({
      ...basePublishedListing,
      status: 'SOLD',
      photos: [],
    });

    await service.markSold(owner, 'listing-1');

    expect(searchIndexEmit).toHaveBeenCalledTimes(1);
    expect(searchIndexEmit).toHaveBeenCalledWith('listing-1', 'delete');
  });

  it('softDelete PUBLISHED → emit delete', async () => {
    const { service, listingUpdate, searchIndexEmit } = buildService();
    listingUpdate.mockResolvedValueOnce({
      ...basePublishedListing,
      status: 'ARCHIVED',
      deletedAt: new Date(),
      photos: [],
    });

    await service.softDelete(owner, 'listing-1');

    expect(searchIndexEmit).toHaveBeenCalledTimes(1);
    expect(searchIndexEmit).toHaveBeenCalledWith('listing-1', 'delete');
  });

  it('softDelete DRAFT → emit не делаем (документа в индексе не было)', async () => {
    const draft = { ...basePublishedListing, status: 'DRAFT' };
    const { service, listingUpdate, searchIndexEmit } = buildService({ listing: draft });
    listingUpdate.mockResolvedValueOnce({
      ...draft,
      status: 'ARCHIVED',
      deletedAt: new Date(),
      photos: [],
    });

    await service.softDelete(owner, 'listing-1');

    expect(searchIndexEmit).not.toHaveBeenCalled();
  });
});

const readyDraft = {
  ...basePublishedListing,
  status: 'DRAFT',
  publishedAt: null as Date | null,
  description: 'Один владелец, полностью обслужен у дилера.',
  photos: [{ id: 'photo-1' }] as unknown[],
};

describe('ListingsService — submit и премодерация', () => {
  it('без записи moderation.listingsRequireApproval публикует сразу и индексирует', async () => {
    const { service, configGet, listingUpdate, searchIndexEmit } = buildService({
      listing: readyDraft as typeof basePublishedListing,
    });

    const result = await service.submit(owner, 'listing-1');

    expect(configGet).toHaveBeenCalledWith('moderation.listingsRequireApproval', false);
    expect(result.status).toBe('PUBLISHED');
    const data = listingUpdate.mock.calls[0]![0].data as { status: string; publishedAt: Date | null };
    expect(data.status).toBe('PUBLISHED');
    expect(data.publishedAt).toBeInstanceOf(Date);
    expect(searchIndexEmit).toHaveBeenCalledWith('listing-1', 'upsert');
  });

  it('при включённой премодерации ставит SUBMITTED и не индексирует', async () => {
    const { service, configGet, listingUpdate, searchIndexEmit } = buildService({
      listing: readyDraft as typeof basePublishedListing,
    });
    configGet.mockResolvedValueOnce(true);

    const result = await service.submit(owner, 'listing-1');

    expect(result.status).toBe('SUBMITTED');
    const data = listingUpdate.mock.calls[0]![0].data as { status: string; publishedAt: Date | null };
    expect(data.status).toBe('SUBMITTED');
    expect(data.publishedAt).toBeNull();
    expect(searchIndexEmit).not.toHaveBeenCalled();
  });
});

describe('ListingsService — createDraft без региона', () => {
  it('отвечает 422 с ошибками по полям, а не падает в Prisma', async () => {
    const { service, regionFindUnique } = buildService();

    const error = await service
      .createDraft(owner, { categoryId: 'cat-1', title: 'Toyota' } as never)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(422);
    const body = (error as HttpException).getResponse() as { errors: Array<{ path: string }> };
    expect(body.errors.map((e) => e.path)).toEqual(['regionId', 'cityId']);
    expect(regionFindUnique).not.toHaveBeenCalled();
  });
});
