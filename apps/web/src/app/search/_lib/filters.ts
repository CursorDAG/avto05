import type { ListingsQueryParams } from '@/lib/api/listings';

export type SortValue =
  | 'DATE_DESC'
  | 'PRICE_ASC'
  | 'PRICE_DESC'
  | 'MILEAGE_ASC'
  | 'YEAR_DESC'
  | 'POWER_DESC'
  | 'RELEVANCE';

export const BODY_TYPES = [
  'SEDAN',
  'HATCHBACK',
  'WAGON',
  'SUV',
  'CROSSOVER',
  'COUPE',
  'LIFTBACK',
  'PICKUP',
  'MINIVAN',
  'CABRIO',
] as const;

export const FUEL_TYPES = [
  'PETROL',
  'DIESEL',
  'HYBRID',
  'ELECTRIC',
  'GAS_LPG',
  'GAS_CNG',
] as const;

export const TRANSMISSIONS = ['MANUAL', 'AUTOMATIC', 'CVT', 'ROBOT'] as const;

export const DRIVES = ['FWD', 'RWD', 'AWD'] as const;

export const CONDITIONS = ['NEW', 'USED', 'DAMAGED'] as const;
export const VEHICLE_ACCOUNTINGS = ['RU', 'KG_GTD', 'KG_TPO', 'KG_QUOTA'] as const;

// [track-W13] Parts enums
export const KINDS = ['VEHICLE', 'PART', 'WHEEL'] as const;
export const PART_CONDITIONS = ['NEW', 'USED', 'REFURBISHED', 'FOR_REPAIR'] as const;
export const PART_ORIGINALITIES = ['OEM', 'ORIGINAL', 'AFTERMARKET', 'UNKNOWN'] as const;

export const SORTS: SortValue[] = [
  'DATE_DESC',
  'PRICE_ASC',
  'PRICE_DESC',
  'MILEAGE_ASC',
  'YEAR_DESC',
  'POWER_DESC',
  'RELEVANCE',
];

export const DEFAULT_LIMIT = 24;

export interface SearchFilters {
  q?: string;
  categoryId?: string;
  brandId?: string;
  modelId?: string;
  generationId?: string;
  regionId?: string;
  cityId?: string;
  yearFrom?: number;
  yearTo?: number;
  priceFrom?: number;
  priceTo?: number;
  mileageFrom?: number;
  mileageTo?: number;
  engineVolumeFrom?: number;
  engineVolumeTo?: number;
  enginePowerFrom?: number;
  enginePowerTo?: number;
  bodyType?: string[];
  fuelType?: string[];
  transmission?: string[];
  drive?: string[];
  condition?: string[];
  isNegotiable?: boolean;
  onlyWithPhoto?: boolean;
  customsCleared?: boolean;
  vehicleAccounting?: string[];
  sort?: SortValue;
  cursor?: string;
  limit?: number;
  // [track-W13] Parts filters
  kind?: 'VEHICLE' | 'PART' | 'WHEEL';
  partCategorySlug?: string;
  partCondition?: string[];
  partOriginality?: string[];
  partNumber?: string;
  partBrand?: string;
  compatibleBrandId?: string;
  compatibleModelId?: string;
}

type ParamsInput =
  | URLSearchParams
  | Record<string, string | string[] | undefined>
  | undefined;

function readString(params: ParamsInput, key: string): string | undefined {
  if (!params) return undefined;
  if (params instanceof URLSearchParams) {
    const v = params.get(key);
    return v && v.length > 0 ? v : undefined;
  }
  const raw = params[key];
  if (Array.isArray(raw)) return raw[0] || undefined;
  return typeof raw === 'string' && raw.length > 0 ? raw : undefined;
}

function readAll(params: ParamsInput, key: string): string[] {
  if (!params) return [];
  if (params instanceof URLSearchParams) {
    return params.getAll(key).filter((v) => v.length > 0);
  }
  const raw = params[key];
  if (Array.isArray(raw)) return raw.filter(Boolean) as string[];
  return typeof raw === 'string' && raw.length > 0 ? [raw] : [];
}

function readNumber(params: ParamsInput, key: string): number | undefined {
  const raw = readString(params, key);
  if (raw === undefined) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

function readBool(params: ParamsInput, key: string): boolean | undefined {
  const raw = readString(params, key);
  if (raw === undefined) return undefined;
  if (raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  return undefined;
}

function readSort(params: ParamsInput): SortValue | undefined {
  const raw = readString(params, 'sort');
  if (!raw) return undefined;
  return (SORTS as readonly string[]).includes(raw) ? (raw as SortValue) : undefined;
}

function pickEnums<T extends string>(
  values: string[],
  allowed: readonly T[],
): T[] | undefined {
  if (values.length === 0) return undefined;
  const allow = new Set(allowed as readonly string[]);
  const out: T[] = [];
  for (const v of values) {
    if (allow.has(v)) out.push(v as T);
  }
  return out.length > 0 ? out : undefined;
}

/**
 * [smart-search] Год в свободном тексте — это фильтр, а не строка поиска.
 * «2012» должно означать «объявления 2012 года», а не совпадение подстроки в
 * заголовке (сейчас год находится только потому, что вписан в title).
 *
 * Диапазон 1950..(текущий+1) намеренно узкий: иначе «2107» (модель ВАЗ)
 * превратилось бы в год.
 */
const YEAR_RE = /\b(19[5-9]\d|20\d{2})\b/g;
const YEAR_MIN = 1950;

export function extractYearsFromQuery(q: string | undefined): {
  query: string | undefined;
  yearFrom?: number;
  yearTo?: number;
} {
  if (!q) return { query: q };
  const maxYear = new Date().getFullYear() + 1;
  const years: number[] = [];
  for (const match of q.matchAll(YEAR_RE)) {
    const year = Number(match[0]);
    if (year >= YEAR_MIN && year <= maxYear) years.push(year);
  }
  if (years.length === 0) return { query: q };

  const cleaned = q.replace(YEAR_RE, ' ').replace(/\s+/g, ' ').trim();
  return {
    query: cleaned.length > 0 ? cleaned : undefined,
    yearFrom: Math.min(...years),
    yearTo: Math.max(...years),
  };
}

export function parseSearchFilters(input: ParamsInput): SearchFilters {
  const kindRaw = readString(input, 'kind');
  const kind = kindRaw && (KINDS as readonly string[]).includes(kindRaw)
    ? (kindRaw as SearchFilters['kind'])
    : undefined;
  const f: SearchFilters = {
    q: readString(input, 'q'),
    categoryId: readString(input, 'categoryId'),
    brandId: readString(input, 'brandId'),
    modelId: readString(input, 'modelId'),
    generationId: readString(input, 'generationId'),
    regionId: readString(input, 'regionId'),
    cityId: readString(input, 'cityId'),
    yearFrom: readNumber(input, 'yearFrom'),
    yearTo: readNumber(input, 'yearTo'),
    priceFrom: readNumber(input, 'priceFrom'),
    priceTo: readNumber(input, 'priceTo'),
    mileageFrom: readNumber(input, 'mileageFrom'),
    mileageTo: readNumber(input, 'mileageTo'),
    engineVolumeFrom: readNumber(input, 'engineVolumeFrom'),
    engineVolumeTo: readNumber(input, 'engineVolumeTo'),
    enginePowerFrom: readNumber(input, 'enginePowerFrom'),
    enginePowerTo: readNumber(input, 'enginePowerTo'),
    bodyType: pickEnums(readAll(input, 'bodyType'), BODY_TYPES),
    fuelType: pickEnums(readAll(input, 'fuelType'), FUEL_TYPES),
    transmission: pickEnums(readAll(input, 'transmission'), TRANSMISSIONS),
    drive: pickEnums(readAll(input, 'drive'), DRIVES),
    condition: pickEnums(readAll(input, 'condition'), CONDITIONS),
    isNegotiable: readBool(input, 'isNegotiable'),
    onlyWithPhoto: readBool(input, 'onlyWithPhoto'),
    customsCleared: readBool(input, 'customsCleared'),
    vehicleAccounting: pickEnums(readAll(input, 'vehicleAccounting'), VEHICLE_ACCOUNTINGS),
    sort: readSort(input),
    cursor: readString(input, 'cursor'),
    limit: readNumber(input, 'limit'),
    kind,
    partCategorySlug: readString(input, 'partCategorySlug'),
    partCondition: pickEnums(readAll(input, 'partCondition'), PART_CONDITIONS),
    partOriginality: pickEnums(readAll(input, 'partOriginality'), PART_ORIGINALITIES),
    partNumber: readString(input, 'partNumber'),
    partBrand: readString(input, 'partBrand'),
    compatibleBrandId: readString(input, 'compatibleBrandId'),
    compatibleModelId: readString(input, 'compatibleModelId'),
  };

  // Явные фильтры по году сильнее того, что набрали в строке поиска.
  if (f.yearFrom === undefined && f.yearTo === undefined && f.q) {
    const parsed = extractYearsFromQuery(f.q);
    if (parsed.yearFrom !== undefined) {
      f.q = parsed.query;
      f.yearFrom = parsed.yearFrom;
      f.yearTo = parsed.yearTo;
    }
  }

  return f;
}

export function filtersToQueryParams(f: SearchFilters): ListingsQueryParams {
  const out: ListingsQueryParams = {};
  if (f.q) out.q = f.q;
  if (f.categoryId) out.categoryId = f.categoryId;
  if (f.brandId) out.brandId = f.brandId;
  if (f.modelId) out.modelId = f.modelId;
  if (f.generationId) out.generationId = f.generationId;
  if (f.regionId) out.regionId = f.regionId;
  if (f.cityId) out.cityId = f.cityId;
  if (f.yearFrom !== undefined) out.yearFrom = f.yearFrom;
  if (f.yearTo !== undefined) out.yearTo = f.yearTo;
  if (f.priceFrom !== undefined) out.priceFrom = f.priceFrom;
  if (f.priceTo !== undefined) out.priceTo = f.priceTo;
  if (f.mileageFrom !== undefined) out.mileageFrom = f.mileageFrom;
  if (f.mileageTo !== undefined) out.mileageTo = f.mileageTo;
  if (f.engineVolumeFrom !== undefined) out.engineVolumeFrom = f.engineVolumeFrom;
  if (f.engineVolumeTo !== undefined) out.engineVolumeTo = f.engineVolumeTo;
  if (f.enginePowerFrom !== undefined) out.enginePowerFrom = f.enginePowerFrom;
  if (f.enginePowerTo !== undefined) out.enginePowerTo = f.enginePowerTo;
  if (f.bodyType?.length) out.bodyType = f.bodyType;
  if (f.fuelType?.length) out.fuelType = f.fuelType;
  if (f.transmission?.length) out.transmission = f.transmission;
  if (f.drive?.length) out.drive = f.drive;
  if (f.condition?.length) out.condition = f.condition;
  if (f.isNegotiable !== undefined) out.isNegotiable = f.isNegotiable;
  if (f.onlyWithPhoto !== undefined) out.onlyWithPhoto = f.onlyWithPhoto;
  if (f.customsCleared !== undefined) out.customsCleared = f.customsCleared;
  if (f.vehicleAccounting?.length) out.vehicleAccounting = f.vehicleAccounting;
  if (f.sort) out.sort = f.sort;
  if (f.cursor) out.cursor = f.cursor;
  if (f.kind) out.kind = f.kind;
  if (f.partCategorySlug) out.partCategorySlug = f.partCategorySlug;
  if (f.partCondition?.length) out.partCondition = f.partCondition;
  if (f.partOriginality?.length) out.partOriginality = f.partOriginality;
  if (f.partNumber) out.partNumber = f.partNumber;
  if (f.partBrand) out.partBrand = f.partBrand;
  if (f.compatibleBrandId) out.compatibleBrandId = f.compatibleBrandId;
  if (f.compatibleModelId) out.compatibleModelId = f.compatibleModelId;
  out.limit = f.limit ?? DEFAULT_LIMIT;
  return out;
}

export function filtersToUrlSearchParams(f: SearchFilters): URLSearchParams {
  const p = new URLSearchParams();
  const add = (k: string, v: string | undefined | null): void => {
    if (v !== undefined && v !== null && v !== '') p.set(k, v);
  };
  add('q', f.q);
  add('categoryId', f.categoryId);
  add('brandId', f.brandId);
  add('modelId', f.modelId);
  add('generationId', f.generationId);
  add('regionId', f.regionId);
  add('cityId', f.cityId);
  add('yearFrom', f.yearFrom !== undefined ? String(f.yearFrom) : undefined);
  add('yearTo', f.yearTo !== undefined ? String(f.yearTo) : undefined);
  add('priceFrom', f.priceFrom !== undefined ? String(f.priceFrom) : undefined);
  add('priceTo', f.priceTo !== undefined ? String(f.priceTo) : undefined);
  add('mileageFrom', f.mileageFrom !== undefined ? String(f.mileageFrom) : undefined);
  add('mileageTo', f.mileageTo !== undefined ? String(f.mileageTo) : undefined);
  add(
    'engineVolumeFrom',
    f.engineVolumeFrom !== undefined ? String(f.engineVolumeFrom) : undefined,
  );
  add('engineVolumeTo', f.engineVolumeTo !== undefined ? String(f.engineVolumeTo) : undefined);
  add('enginePowerFrom', f.enginePowerFrom !== undefined ? String(f.enginePowerFrom) : undefined);
  add('enginePowerTo', f.enginePowerTo !== undefined ? String(f.enginePowerTo) : undefined);
  for (const v of f.bodyType ?? []) p.append('bodyType', v);
  for (const v of f.fuelType ?? []) p.append('fuelType', v);
  for (const v of f.transmission ?? []) p.append('transmission', v);
  for (const v of f.drive ?? []) p.append('drive', v);
  for (const v of f.condition ?? []) p.append('condition', v);
  if (f.isNegotiable !== undefined) p.set('isNegotiable', f.isNegotiable ? 'true' : 'false');
  if (f.onlyWithPhoto !== undefined) p.set('onlyWithPhoto', f.onlyWithPhoto ? 'true' : 'false');
  if (f.customsCleared !== undefined) p.set('customsCleared', f.customsCleared ? 'true' : 'false');
  for (const v of f.vehicleAccounting ?? []) p.append('vehicleAccounting', v);
  if (f.sort) p.set('sort', f.sort);
  if (f.kind) p.set('kind', f.kind);
  if (f.partCategorySlug) p.set('partCategorySlug', f.partCategorySlug);
  for (const v of f.partCondition ?? []) p.append('partCondition', v);
  for (const v of f.partOriginality ?? []) p.append('partOriginality', v);
  if (f.partNumber) p.set('partNumber', f.partNumber);
  if (f.partBrand) p.set('partBrand', f.partBrand);
  if (f.compatibleBrandId) p.set('compatibleBrandId', f.compatibleBrandId);
  if (f.compatibleModelId) p.set('compatibleModelId', f.compatibleModelId);
  return p;
}

export function countActiveFilters(f: SearchFilters): number {
  let n = 0;
  if (f.q) n += 1;
  if (f.categoryId) n += 1;
  if (f.brandId) n += 1;
  if (f.modelId) n += 1;
  if (f.generationId) n += 1;
  if (f.regionId) n += 1;
  if (f.cityId) n += 1;
  if (f.yearFrom !== undefined || f.yearTo !== undefined) n += 1;
  if (f.priceFrom !== undefined || f.priceTo !== undefined) n += 1;
  if (f.mileageFrom !== undefined || f.mileageTo !== undefined) n += 1;
  if (f.engineVolumeFrom !== undefined || f.engineVolumeTo !== undefined) n += 1;
  if (f.enginePowerFrom !== undefined || f.enginePowerTo !== undefined) n += 1;
  if (f.bodyType?.length) n += 1;
  if (f.fuelType?.length) n += 1;
  if (f.transmission?.length) n += 1;
  if (f.drive?.length) n += 1;
  if (f.condition?.length) n += 1;
  if (f.isNegotiable) n += 1;
  if (f.onlyWithPhoto) n += 1;
  if (f.customsCleared !== undefined) n += 1;
  if (f.vehicleAccounting?.length) n += 1;
  if (f.partCategorySlug) n += 1;
  if (f.partCondition?.length) n += 1;
  if (f.partOriginality?.length) n += 1;
  if (f.partNumber) n += 1;
  if (f.partBrand) n += 1;
  if (f.compatibleBrandId) n += 1;
  return n;
}
