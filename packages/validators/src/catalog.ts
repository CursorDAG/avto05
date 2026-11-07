import { z } from 'zod';
import { Id } from './common.js';
import { BodyType, DriveType, FuelType, Transmission } from './enums.js';

export const BrandDto = z
  .object({
    id: Id,
    slug: z.string(),
    name: z.string(),
    logoUrl: z.string().url().nullable(),
    popular: z.boolean(),
    sortOrder: z.number().int(),
  })
  .openapi('BrandDto');

export const BrandsResponse = z.object({ items: z.array(BrandDto) }).openapi('BrandsResponse');

// Регион влияет на порядок марок: для Дагестана китайские бренды — массовый
// сегмент, поэтому они идут раньше европейских/японских в фильтрах.
export const BrandsQuery = z
  .object({
    regionIso: z.string().min(2).max(8).optional(),
  })
  .openapi('BrandsQuery');

export const ModelDto = z
  .object({
    id: Id,
    brandId: Id,
    slug: z.string(),
    name: z.string(),
    bodyTypes: z.array(BodyType),
  })
  .openapi('ModelDto');

export const ModelsResponse = z.object({ items: z.array(ModelDto) }).openapi('ModelsResponse');

export const GenerationDto = z
  .object({
    id: Id,
    modelId: Id,
    name: z.string(),
    yearStart: z.number().int(),
    yearEnd: z.number().int().nullable(),
    imageUrl: z.string().url().nullable(),
  })
  .openapi('GenerationDto');

export const GenerationsResponse = z
  .object({ items: z.array(GenerationDto) })
  .openapi('GenerationsResponse');

export const TrimDto = z
  .object({
    id: Id,
    generationId: Id,
    generationName: z.string(),
    name: z.string(),
    enginePower: z.number().int().nullable(),
    engineVolume: z.number().nullable(),
    fuelType: FuelType,
    transmission: Transmission,
    drive: DriveType,
  })
  .openapi('TrimDto');

export const TrimsResponse = z.object({ items: z.array(TrimDto) }).openapi('TrimsResponse');

export const SettlementType = z
  .enum(['CITY', 'TOWN', 'PGT', 'VILLAGE', 'SELO', 'AUL', 'STANITSA', 'KHUTOR'])
  .openapi('SettlementType');

export const RegionDto = z
  .object({
    id: Id,
    iso: z.string(),
    name: z.string(),
    priorityWeight: z.number().int().default(0),
  })
  .openapi('RegionDto');

export const RegionsResponse = z.object({ items: z.array(RegionDto) }).openapi('RegionsResponse');

export const CityDto = z
  .object({
    id: Id,
    regionId: Id,
    name: z.string(),
    type: SettlementType,
    population: z.number().int().nullable(),
    lat: z.number(),
    lng: z.number(),
    popular: z.boolean(),
  })
  .openapi('CityDto');

export const CitiesResponse = z.object({ items: z.array(CityDto) }).openapi('CitiesResponse');

export const CitySearchQuery = z
  .object({
    q: z.string().min(1).max(64),
    regionId: Id.optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .openapi('CitySearchQuery', {
    description:
      'Параметры autocomplete-поиска населённых пунктов. q — подстрока (case-insensitive). ' +
      'Сортировка: совпадения от начала имени → подстрока → similarity. ' +
      'regionId опционален — без него ищем по всей стране.',
  });

export const CategoryDto = z
  .object({
    id: Id,
    parentId: Id.nullable(),
    slug: z.string(),
    name: z.string(),
    iconUrl: z.string().url().nullable(),
    isActive: z.boolean(),
    sortOrder: z.number().int(),
  })
  .openapi('CategoryDto');

export const CategoriesResponse = z
  .object({ items: z.array(CategoryDto) })
  .openapi('CategoriesResponse');

// [W3] Сокращённое DTO для главной: марка + счётчик опубликованных объявлений.
// Используется на секции «Популярные марки» — не дублирует BrandDto, чтобы не
// возить лишние поля (sortOrder, popular) в сетке на главной.
export const BrandPopularDto = z
  .object({
    id: Id,
    slug: z.string(),
    name: z.string(),
    logoUrl: z.string().url().nullable(),
    listingCount: z.number().int().nonnegative(),
  })
  .openapi('BrandPopularDto');

export const BrandsPopularResponse = z
  .object({ items: z.array(BrandPopularDto) })
  .openapi('BrandsPopularResponse');

export const BrandsPopularQuery = z
  .object({
    limit: z.coerce.number().int().min(1).max(50).default(12),
  })
  .openapi('BrandsPopularQuery');

// [W3] Город + регион + счётчик — для сетки «Популярные города» на главной.
export const CityPopularDto = z
  .object({
    id: Id,
    name: z.string(),
    regionId: Id,
    regionName: z.string(),
    regionIso: z.string(),
    listingCount: z.number().int().nonnegative(),
  })
  .openapi('CityPopularDto');

export const CitiesPopularResponse = z
  .object({ items: z.array(CityPopularDto) })
  .openapi('CitiesPopularResponse');

export const CitiesPopularQuery = z
  .object({
    regionIso: z.string().min(2).max(10).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(12),
  })
  .openapi('CitiesPopularQuery');

// [W3] Плитки-категории на главной: cars-new / cars-used + счётчик.
export const CategoryCountDto = z
  .object({
    id: Id,
    slug: z.string(),
    name: z.string(),
    listingCount: z.number().int().nonnegative(),
  })
  .openapi('CategoryCountDto');

export const CategoryCountsResponse = z
  .object({ items: z.array(CategoryCountDto) })
  .openapi('CategoryCountsResponse');

export const SuggestQuery = z
  .object({
    q: z.string().min(1).max(64),
    types: z
      .array(z.enum(['BRAND', 'MODEL', 'CITY']))
      .optional()
      .openapi({ description: 'Фильтр по типам подсказок.' }),
  })
  .openapi('SuggestQuery');

export const SuggestItem = z
  .object({
    type: z.enum(['BRAND', 'MODEL', 'CITY']),
    id: Id,
    label: z.string(),
    secondaryLabel: z.string().nullable(),
    // [smart-search] Идентификаторы для перехода по подсказке фильтром, а не
    // текстом. Иначе клик по «LADA Priora» уходит как q="LADA (ВАЗ) Priora",
    // Meilisearch отбрасывает несовпавшее слово и отдаёт все LADA.
    brandId: Id.optional(),
    modelId: Id.optional(),
    regionId: Id.optional(),
  })
  .openapi('SuggestItem');

export const SuggestResponse = z.object({ items: z.array(SuggestItem) }).openapi('SuggestResponse');
