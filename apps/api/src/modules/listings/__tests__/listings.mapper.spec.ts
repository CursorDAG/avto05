import { Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';

import { mapListingToDto, type ListingWithPhotos } from '../listings.mapper.js';

const NOW = new Date('2026-10-31T12:00:00Z');

function buildListing(overrides: Partial<ListingWithPhotos> = {}): ListingWithPhotos {
  return {
    id: 'listing-1',
    shortId: 'abc123',
    authorId: 'user-1',
    categoryId: 'cat-1',
    brandId: 'brand-1',
    brandName: 'Toyota',
    modelId: 'model-1',
    modelName: 'Camry',
    generationId: null,
    trimId: null,
    title: 'Toyota Camry 2020',
    description: 'test',
    price: new Prisma.Decimal('1000000.00'),
    currency: 'RUB',
    isNegotiable: false,
    isExchange: false,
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
    contactPhone: null,
    attributes: {},
    status: 'PUBLISHED',
    publishedAt: NOW,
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
    kind: 'VEHICLE',
    partCondition: null,
    partOriginality: null,
    partNumber: null,
    partBrand: null,
    partCategorySlug: null,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    photos: [],
    promotions: [],
    ...overrides,
  } as unknown as ListingWithPhotos;
}

describe('mapListingToDto — address', () => {
  it('отдаёт адрес объявления в DTO', () => {
    const dto = mapListingToDto(buildListing({ address: 'ул. Ленина, 10' }));
    expect(dto.address).toBe('ул. Ленина, 10');
  });

  it('address = null (старые объявления) → поле не сериализуется как null', () => {
    const dto = mapListingToDto(buildListing({ address: null }));
    expect(dto.address).toBeUndefined();
  });
});

describe('mapListingToDto — контакты', () => {
  it('без телефона: hasContactPhone=false, verified=false, самого номера в DTO нет', () => {
    const dto = mapListingToDto(buildListing({ contactPhone: null }));
    expect(dto.hasContactPhone).toBe(false);
    expect(dto.contactPhoneVerified).toBe(false);
    expect(dto.contactPhone).toBeUndefined();
  });

  it('неподтверждённый номер не утекает в DTO, но флаги честные', () => {
    const dto = mapListingToDto(buildListing({ contactPhone: '+79281112233' }));
    expect(dto.hasContactPhone).toBe(true);
    expect(dto.contactPhoneVerified).toBe(false);
    expect(dto.contactPhone).toBeUndefined();
  });

  it('подтверждённый номер отдаёт contactPhoneVerified=true', () => {
    const dto = mapListingToDto(buildListing({ contactPhone: '+79281112233' }), {
      contactPhoneVerified: true,
    });
    expect(dto.hasContactPhone).toBe(true);
    expect(dto.contactPhoneVerified).toBe(true);
  });

  it('contactPhoneVerified не может быть true без номера', () => {
    const dto = mapListingToDto(buildListing({ contactPhone: null }), {
      contactPhoneVerified: true,
    });
    expect(dto.contactPhoneVerified).toBe(false);
  });

  it('владельцу/модератору номер отдаётся для формы редактирования', () => {
    const dto = mapListingToDto(buildListing({ contactPhone: '+79281112233' }), {
      exposeContactPhone: true,
    });
    expect(dto.contactPhone).toBe('+79281112233');
  });
});
