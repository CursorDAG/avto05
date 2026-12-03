import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';

import { ListingsService } from '../listings.service.js';

const NOW = new Date('2026-05-06T12:00:00.000Z');

const basePublishedListing = {
  id: 'listing-1',
  shortId: 'DCPKTZ',
  authorId: 'user-1',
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
  transmission: 'AUTOMATIC',
  drive: 'FWD',
  enginePower: 180,
  engineVolume: 2.5,
  color: 'white',
  ownersCount: 1,
  hasPts: true,
  ptsType: 'ORIGINAL',
  customsCleared: true,
  vehicleAccounting: 'RU',
  condition: 'USED',
  regionId: 'region-1',
  regionName: 'Дагестан',
  cityId: 'city-1',
  cityName: 'Махачкала',
  lat: null,
  lng: null,
  address: null,
  // [contract-change 2026-12-03] Телефон объявления необязателен.
  contactPhone: null as string | null,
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
  photos: [] as unknown[],
};

interface BuildOpts {
  listing?: Record<string, unknown> | null;
  dealer?: { contactPhone: string; status: 'ACTIVE' | 'PENDING' | 'SUSPENDED' } | null;
  /** Сколько VerifiedPhone-записей «найтись» для номера автора. */
  verifiedCount?: number;
}

function buildService(opts: BuildOpts = {}) {
  const listingFindFirst = vi
    .fn()
    .mockResolvedValue(opts.listing === undefined ? basePublishedListing : opts.listing);
  const listingUpdate = vi.fn().mockResolvedValue({});
  const dealerProfileFindUnique = vi.fn().mockResolvedValue(opts.dealer ?? null);
  const verifiedPhoneCount = vi.fn().mockResolvedValue(opts.verifiedCount ?? 0);

  const prisma = {
    listing: { findFirst: listingFindFirst, update: listingUpdate },
    dealerProfile: { findUnique: dealerProfileFindUnique },
    verifiedPhone: { count: verifiedPhoneCount },
  } as unknown as ConstructorParameters<typeof ListingsService>[0];

  const noop = vi.fn();
  const history = { record: noop } as unknown as ConstructorParameters<typeof ListingsService>[1];
  const events = { emit: noop } as unknown as ConstructorParameters<typeof ListingsService>[2];
  const analytics = {
    capture: noop,
    identify: noop,
    isEnabled: false,
    onModuleDestroy: noop,
  } as unknown as ConstructorParameters<typeof ListingsService>[3];
  const searchIndex = {
    emitListingChanged: noop,
  } as unknown as ConstructorParameters<typeof ListingsService>[4];
  const meili = { enabled: false } as unknown as ConstructorParameters<typeof ListingsService>[5];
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

  return {
    service,
    listingUpdate,
    dealerProfileFindUnique,
    verifiedPhoneCount,
  };
}

describe('ListingsService.revealContact', () => {
  it('отдаёт телефон из объявления с verified=false, если номер не подтверждён', async () => {
    const { service, listingUpdate } = buildService({
      listing: { ...basePublishedListing, contactPhone: '+79281112233' },
      verifiedCount: 0,
    });

    const res = await service.revealContact('DCPKTZ');

    expect(res.source).toBe('LISTING_PHONE');
    expect(res.verified).toBe(false);
    expect(res.phone).toBe('+79281112233');
    expect(res.phoneFormatted).toBe('+7 (928) 111-22-33');
    expect(res.revealedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(listingUpdate).toHaveBeenCalledWith({
      where: { id: 'listing-1' },
      data: { contactsCount: { increment: 1 } },
    });
  });

  it('помечает номер подтверждённым, если он есть в VerifiedPhone автора', async () => {
    const { service, verifiedPhoneCount } = buildService({
      listing: { ...basePublishedListing, contactPhone: '+79282223344' },
      verifiedCount: 1,
    });

    const res = await service.revealContact('DCPKTZ');

    expect(res.source).toBe('VERIFIED_PHONE');
    expect(res.verified).toBe(true);
    expect(res.phone).toBe('+79282223344');
    expect(verifiedPhoneCount).toHaveBeenCalledWith({
      where: { userId: 'user-1', phone: '+79282223344' },
    });
  });

  it('без телефона в объявлении отдаёт подтверждённый контакт активного дилера', async () => {
    const { service, listingUpdate } = buildService({
      dealer: { contactPhone: '+7 (495) 123-45-67', status: 'ACTIVE' },
    });

    const res = await service.revealContact('DCPKTZ');

    expect(res.source).toBe('DEALER_PROFILE');
    expect(res.verified).toBe(true);
    expect(res.phone).toBe('+74951234567');
    expect(res.phoneFormatted).toBe('+7 (495) 123-45-67');
    expect(listingUpdate).toHaveBeenCalledTimes(1);
  });

  it('игнорирует не-ACTIVE DealerProfile', async () => {
    const { service } = buildService({
      dealer: { contactPhone: '+74951234567', status: 'PENDING' },
    });

    await expect(service.revealContact('DCPKTZ')).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'contact_phone_missing', status: 404 }),
    });
  });

  it('без телефона и без активного дилера отвечает 404 contact_phone_missing', async () => {
    const { service, listingUpdate } = buildService({ dealer: null });

    await expect(service.revealContact('DCPKTZ')).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'contact_phone_missing', status: 404 }),
    });
    expect(listingUpdate).not.toHaveBeenCalled();
  });

  it('404 для несуществующего listing', async () => {
    const { service } = buildService({ listing: null });
    await expect(service.revealContact('ZZZZZZ')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('404 для не-PUBLISHED (DRAFT) listing', async () => {
    const draft = { ...basePublishedListing, status: 'DRAFT' };
    const { service } = buildService({ listing: draft });
    await expect(service.revealContact('DCPKTZ')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('404 для soft-deleted listing', async () => {
    const deleted = { ...basePublishedListing, deletedAt: NOW };
    const { service } = buildService({ listing: deleted });
    await expect(service.revealContact('DCPKTZ')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('contactsCount растёт при повторных вызовах', async () => {
    const { service, listingUpdate } = buildService({
      listing: { ...basePublishedListing, contactPhone: '+79283334455' },
      verifiedCount: 1,
    });

    await service.revealContact('DCPKTZ');
    await service.revealContact('DCPKTZ');

    expect(listingUpdate).toHaveBeenCalledTimes(2);
    expect(listingUpdate).toHaveBeenNthCalledWith(2, {
      where: { id: 'listing-1' },
      data: { contactsCount: { increment: 1 } },
    });
  });
});
