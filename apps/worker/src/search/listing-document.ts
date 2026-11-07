// [track-D-phase3] Маппинг Listing → Meilisearch document.
// Контракт полей синхронен с LISTING_INDEX_SETTINGS (listing-index.ts).
// Расширение scope (новые фильтры/сортировки) — отдельный PR с маркером
// [contract-change], потому что меняет ranking и ломает существующие запросы.

import {
  activePromotions,
  buildSearchText,
  promotionRank,
  type PromotionType,
} from '@avto05/validators';

export interface ListingForIndex {
  id: string;
  shortId: string;
  title: string;
  description: string;
  status: string;
  brandId: string | null;
  brandName: string | null;
  modelId: string | null;
  modelName: string | null;
  regionId: string;
  cityId: string;
  year: number | null;
  // Decimal | string | number — все варианты, как Prisma может отдать price.
  price: { toString(): string } | string | number;
  bodyType: string | null;
  fuelType: string | null;
  transmission: string | null;
  drive: string | null;
  // [contract-change 2026-10-31] Независимые продвижения: «Срочно» и «ТОП»
  // могут быть активны одновременно, у каждой записи свой срок.
  promotions: Array<{ type: PromotionType; until: Date }>;
  vehicleAccounting: string;
  createdAt: Date;
  // [track-W12] Parts API.
  kind: 'VEHICLE' | 'PART' | 'WHEEL' | 'PART_REQUEST';
  partCategorySlug: string | null;
  partCondition: 'NEW' | 'USED' | 'REFURBISHED' | 'FOR_REPAIR' | null;
  partOriginality: 'OEM' | 'ORIGINAL' | 'AFTERMARKET' | 'UNKNOWN' | null;
  partBrand: string | null;
  partNumber: string | null;
  partCompat?: Array<{ brandId: string; modelId: string | null }>;
}

export interface ListingDocument {
  id: string;
  shortId: string;
  title: string;
  description: string;
  // [smart-search] Нормализованный + транслитерированный текст для поиска.
  // Позволяет находить «LADA Vesta» по запросу «веста».
  searchText: string;
  status: string;
  brandId: string | null;
  brand: { name: string | null };
  modelId: string | null;
  model: { name: string | null };
  regionId: string;
  cityId: string;
  year: number | null;
  priceAmount: number;
  bodyType: string | null;
  fuelType: string | null;
  transmission: string | null;
  driveType: string | null;
  // Типы активных на момент индексации продвижений (для facet-фильтров).
  promotionTypes: string[];
  // Вес самого сильного активного продвижения; 0 — продвижения нет.
  promotionRank: number;
  createdAt: number;
  // [track-W12] Parts API.
  kind: string;
  partCategorySlug: string | null;
  partCondition: string | null;
  partOriginality: string | null;
  partBrand: string | null;
  partNumber: string | null;
  compatibleBrandIds: string[];
  compatibleModelIds: string[];
  vehicleAccounting: string;
}

function priceToNumber(price: ListingForIndex['price']): number {
  if (typeof price === 'number') return price;
  const s = typeof price === 'string' ? price : price.toString();
  const n = Number.parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

export function buildListingDocument(
  listing: ListingForIndex,
  now: Date = new Date(),
): ListingDocument {
  const compat = listing.partCompat ?? [];
  const compatibleBrandIds = Array.from(
    new Set(compat.map((c) => c.brandId).filter((v): v is string => !!v)),
  );
  const compatibleModelIds = Array.from(
    new Set(compat.map((c) => c.modelId).filter((v): v is string => typeof v === 'string')),
  );
  // Истёкшие записи в документ не попадают: устаревший промо-бейдж в выдаче
  // хуже, чем его отсутствие (документ переиндексируется по событию).
  const active = activePromotions(listing.promotions, now);

  return {
    id: listing.id,
    shortId: listing.shortId,
    title: listing.title,
    description: listing.description,
    searchText: buildSearchText([
      listing.brandName,
      listing.modelName,
      listing.title,
      // Год отдельным полем, а не только внутри заголовка: объявление с
      // названием без года всё равно должно находиться по «2019».
      listing.year !== null ? String(listing.year) : null,
      listing.description,
      listing.partBrand,
      listing.partNumber,
    ]),
    status: listing.status,
    brandId: listing.brandId,
    brand: { name: listing.brandName },
    modelId: listing.modelId,
    model: { name: listing.modelName },
    regionId: listing.regionId,
    cityId: listing.cityId,
    year: listing.year,
    priceAmount: priceToNumber(listing.price),
    bodyType: listing.bodyType,
    fuelType: listing.fuelType,
    transmission: listing.transmission,
    driveType: listing.drive,
    promotionTypes: active.map((promotion) => promotion.type),
    promotionRank: promotionRank(listing.promotions, now),
    createdAt: listing.createdAt.getTime(),
    kind: listing.kind,
    partCategorySlug: listing.partCategorySlug,
    partCondition: listing.partCondition,
    partOriginality: listing.partOriginality,
    partBrand: listing.partBrand,
    partNumber: listing.partNumber,
    compatibleBrandIds,
    compatibleModelIds,
    vehicleAccounting: listing.vehicleAccounting,
  };
}
