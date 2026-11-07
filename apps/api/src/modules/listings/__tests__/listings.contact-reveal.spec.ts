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
  photos: [] as unknown[],
};

interface BuildOpts {
  listing?: Record<string, unknown> | null;
  dealer?: { contactPhone: string; status: 'ACTIVE' | 'PENDING' | 'SUSPENDED' } | null;
  verifiedPhone?: { phone: string } | null;
}

function buildService(opts: BuildOpts = {}) {
  const listingFindFirst = vi
    .fn()
    .mockResolvedValue(opts.listing === undefined ? basePublishedListing : opts.listing);
  const listingUpdate = vi.fn().mockResolvedValue({});
  const dealerProfileFindUnique = vi.fn().mockResolvedValue(opts.dealer ?? null);
  const verifiedPhoneFindFirst = vi.fn().mockResolvedValue(opts.verifiedPhone ?? null);

  const prisma = {
    listing: { findFirst: listingFindFirst, update: listingUpdate },
    dealerProfile: { findUnique: dealerProfileFindUnique },
    verifiedPhone: { findFirst: verifiedPhoneFindFirst },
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

  return { service, listingUpdate, dealerProfileFindUnique, verifiedPhoneFindFirst };
}

describe('ListingsService.revealContact', () => {
  it('возвращает номер дилера (приоритет) и инкрементит contactsCount', async () => {
    const { service, listingUpdate, verifiedPhoneFindFirst } = buildService({
      dealer: { contactPhone: '+7 (495) 123-45-67', status: 'ACTIVE' },
      verifiedPhone: { phone: '+79280000001' },
    });

    const res = await service.revealContact('DCPKTZ');

    expect(res.source).toBe('DEALER_PROFILE');
    expect(res.phone).toBe('+74951234567');
    expect(res.phoneFormatted).toBe('+7 (495) 123-45-67');
    expect(res.revealedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(listingUpdate).toHaveBeenCalledWith({
      where: { id: 'listing-1' },
      data: { contactsCount: { increment: 1 } },
    });
    // dealer-ветка не должна обращаться к verifiedPhone
    expect(verifiedPhoneFindFirst).not.toHaveBeenCalled();
  });

  it('игнорирует не-ACTIVE DealerProfile и берёт VerifiedPhone автора', async () => {
    const { service, listingUpdate } = buildService({
      dealer: { contactPhone: '+74951234567', status: 'PENDING' },
      verifiedPhone: { phone: '+79280000002' },
    });

    const res = await service.revealContact('DCPKTZ');

    expect(res.source).toBe('VERIFIED_PHONE');
    expect(res.phone).toBe('+79280000002');
    expect(res.phoneFormatted).toBe('+7 (928) 000-00-02');
    expect(listingUpdate).toHaveBeenCalledTimes(1);
  });

  it('возвращает VerifiedPhone автора когда дилера нет (isPrimary не обязателен)', async () => {
    const { service, listingUpdate, verifiedPhoneFindFirst } = buildService({
      dealer: null,
      verifiedPhone: { phone: '+79280000003' },
    });

    const res = await service.revealContact('DCPKTZ');

    expect(res.source).toBe('VERIFIED_PHONE');
    expect(res.phone).toBe('+79280000003');
    expect(listingUpdate).toHaveBeenCalledTimes(1);
    // Верификация создаёт записи с isPrimary=false — фильтр по нему прятал все номера.
    expect(verifiedPhoneFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'user-1' },
        orderBy: [{ isPrimary: 'desc' }, { verifiedAt: 'desc' }],
      }),
    );
  });

  it('в production без VerifiedPhone отдаёт 404, а не demo-номер', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    try {
      const { service, listingUpdate } = buildService({ dealer: null, verifiedPhone: null });

      await expect(service.revealContact('DCPKTZ')).rejects.toBeInstanceOf(NotFoundException);
      expect(listingUpdate).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('fallback на demo-номер если ни дилера, ни VerifiedPhone (qa-сид)', async () => {
    const { service, listingUpdate } = buildService({
      dealer: null,
      verifiedPhone: null,
    });

    const res = await service.revealContact('DCPKTZ');

    expect(res.phone).toBe('+79280000000');
    expect(res.source).toBe('VERIFIED_PHONE');
    // fallback не инкрементит счётчик — это служебный путь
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

  it('contactsCount растёт по два раза при повторных вызовах', async () => {
    const { service, listingUpdate } = buildService({
      verifiedPhone: { phone: '+79280000004' },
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
