import type {
  Prisma,
  Listing,
  ListingPartCompat,
  ListingPhoto,
  ListingPromotion,
} from '@avto05/db';
import {
  activePromotions,
  type ListingDto as ListingDtoSchema,
  type ListingListItem as ListingListItemSchema,
  type ListingPhotoDto as ListingPhotoDtoSchema,
} from '@avto05/validators';
import type { z } from 'zod';

export type ListingDto = z.infer<typeof ListingDtoSchema>;
export type ListingListItem = z.infer<typeof ListingListItemSchema>;
export type ListingPhotoDto = z.infer<typeof ListingPhotoDtoSchema>;

export type ListingWithPhotos = Listing & {
  photos: ListingPhoto[];
  // [contract-change 2026-10-31] Обязательный include: маппер отдаёт только
  // активные на момент ответа продвижения (until > now).
  promotions: ListingPromotion[];
  // [track-W12] partCompat — опциональный include. Когда не загружен,
  // mapListingToDto не возвращает поле compatibleVehicles.
  partCompat?: ListingPartCompat[];
  // Подтягивается только в карточке объявления; в списках не нужен.
  generation?: { name: string } | null;
};

export interface ListingMapExtras {
  /** Подтверждён ли contactPhone площадкой (считается по VerifiedPhone автора). */
  contactPhoneVerified?: boolean;
  /**
   * Отдать сам номер в DTO. Только владельцу и модераторам — форма
   * редактирования должна показать текущее значение. Покупателю номер
   * приходит исключительно через POST /listings/:id/contact-reveal.
   */
  exposeContactPhone?: boolean;
}

function decimalToString(value: Prisma.Decimal | string | number): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return value.toFixed(2);
  return value.toFixed(2);
}

function isoOrNull(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function iso(value: Date): string {
  return value.toISOString();
}

// [contract-change 2026-10-31] В DTO попадают только действующие записи:
// истёкшие promotion-строки хранятся в БД до уборки, но наружу не отдаются.
// Порядок — по весу типа (URGENT → TOP → …), см. promotionRank.
function mapPromotions(promotions: ListingPromotion[]): ListingDto['promotions'] {
  return activePromotions(promotions).map(({ type, until }) => ({
    type,
    until: iso(until),
  }));
}

export function mapPhoto(photo: ListingPhoto): ListingPhotoDto {
  return {
    id: photo.id,
    url: photo.url,
    thumbUrl: photo.thumbUrl,
    width: photo.width,
    height: photo.height,
    sortOrder: photo.sortOrder,
    blurredPlateUrl: photo.blurredPlateUrl ?? null,
  };
}

export function mapListingToDto(
  listing: ListingWithPhotos,
  extras: ListingMapExtras = {},
): ListingDto {
  const hasContactPhone = Boolean(listing.contactPhone);
  return {
    id: listing.id,
    shortId: listing.shortId,
    authorId: listing.authorId,
    categoryId: listing.categoryId,

    title: listing.title,
    description: listing.description,
    price: decimalToString(listing.price),
    currency: listing.currency,
    isNegotiable: listing.isNegotiable,
    isExchange: listing.isExchange,

    brandId: listing.brandId,
    brandName: listing.brandName,
    modelId: listing.modelId,
    modelName: listing.modelName,
    generationName: listing.generation?.name ?? undefined,
    generationId: listing.generationId ?? undefined,
    trimId: listing.trimId ?? undefined,

    year: listing.year,
    mileage: listing.mileage,
    vin: listing.vin ?? undefined,
    govPlate: listing.govPlate ?? undefined,
    bodyType: listing.bodyType,
    fuelType: listing.fuelType,
    transmission: listing.transmission,
    drive: listing.drive,
    enginePower: listing.enginePower ?? undefined,
    engineVolume: listing.engineVolume ?? undefined,
    color: listing.color,
    ownersCount: listing.ownersCount ?? undefined,
    hasPts: listing.hasPts ?? undefined,
    ptsType: listing.ptsType ?? undefined,
    customsCleared: listing.customsCleared,
    vehicleAccounting: listing.vehicleAccounting,
    condition: listing.condition,

    regionId: listing.regionId,
    regionName: listing.regionName,
    cityId: listing.cityId,
    cityName: listing.cityName,
    lat: listing.lat ?? undefined,
    lng: listing.lng ?? undefined,
    address: listing.address ?? undefined,

    // [contract-change 2026-12-03] Телефон необязателен: наружу отдаём только
    // «есть/подтверждён», сам номер — через contact-reveal (или владельцу).
    hasContactPhone,
    contactPhoneVerified: hasContactPhone && (extras.contactPhoneVerified ?? false),
    contactPhone: extras.exposeContactPhone ? (listing.contactPhone ?? null) : undefined,

    attributes: (listing.attributes ?? {}) as Record<string, unknown>,

    status: listing.status,
    publishedAt: isoOrNull(listing.publishedAt),
    expiresAt: isoOrNull(listing.expiresAt),
    rejectReason: listing.rejectReason ?? null,
    viewsCount: listing.viewsCount,
    favoritesCount: listing.favoritesCount,
    contactsCount: listing.contactsCount,
    promotions: mapPromotions(listing.promotions),

    photos: [...listing.photos].sort((a, b) => a.sortOrder - b.sortOrder).map(mapPhoto),

    // [track-W12] Parts API.
    kind: listing.kind,
    partCondition: listing.partCondition ?? null,
    partOriginality: listing.partOriginality ?? null,
    partNumber: listing.partNumber ?? null,
    partBrand: listing.partBrand ?? null,
    partCategorySlug: listing.partCategorySlug ?? null,
    ...(listing.partCompat
      ? {
          compatibleVehicles: listing.partCompat.map((c) => ({
            brandId: c.brandId,
            modelId: c.modelId ?? null,
            generationId: c.generationId ?? null,
            yearFrom: c.yearFrom ?? null,
            yearTo: c.yearTo ?? null,
          })),
        }
      : {}),

    createdAt: iso(listing.createdAt),
    updatedAt: iso(listing.updatedAt),
  };
}

export function mapListingToListItem(listing: ListingWithPhotos): ListingListItem {
  const cover = [...listing.photos].sort((a, b) => a.sortOrder - b.sortOrder)[0];
  return {
    id: listing.id,
    shortId: listing.shortId,
    title: listing.title,
    price: decimalToString(listing.price),
    currency: listing.currency,
    year: listing.year!,
    mileage: listing.mileage!,
    bodyType: listing.bodyType!,
    fuelType: listing.fuelType!,
    transmission: listing.transmission!,
    engineVolume: listing.engineVolume ?? undefined,
    enginePower: listing.enginePower ?? undefined,
    brandName: listing.brandName!,
    modelName: listing.modelName!,
    cityName: listing.cityName!,
    regionName: listing.regionName!,
    status: listing.status,
    publishedAt: isoOrNull(listing.publishedAt),
    promotions: mapPromotions(listing.promotions),
    customsCleared: listing.customsCleared,
    vehicleAccounting: listing.vehicleAccounting,
    cover: cover ? mapPhoto(cover) : null,
  };
}
