import { createHash } from 'node:crypto';

import type {
  BrandDto,
  BrandPopularDto,
  CategoryCountDto,
  CategoryDto,
  CityDto,
  CityPopularDto,
  GenerationDto,
  ModelDto,
  RegionDto,
  SuggestItemDto,
  TrimDto,
} from '@avto05/types';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

import { CatalogCache } from './catalog.cache.js';
import { rankSuggestions, type SuggestEntry } from './suggest.js';

export type { BrandDto, ModelDto, GenerationDto, RegionDto, CityDto, CategoryDto, TrimDto };
export type { BrandPopularDto, CityPopularDto, CategoryCountDto };
export type SuggestItem = SuggestItemDto;

const TTL_LONG = 3600;
const TTL_SUGGEST = 300;
// [W3] Счётчики на главной — минимальный кеш, чтобы новые публикации были
// заметны в течение ~2 минут (клиентский Cache-Control даёт 120s + SWR 600s).
const TTL_POPULAR = 120;

// Массовые для Дагестана китайские марки. Порядок задан вручную: Changan,
// Chery и Haval ищут чаще всего, остальные — по алфавиту бренда.
const DAGESTAN_CHINESE_BRANDS = [
  'changan',
  'chery',
  'haval',
  'geely',
  'exeed',
  'tank',
  'omoda',
  'byd',
  'gac',
  'jaecoo',
  'jetour',
  'kaiyi',
  'faw',
  'lifan',
  'great-wall',
] as const;

const DAGESTAN_CHINESE_RANK = new Map<string, number>(
  DAGESTAN_CHINESE_BRANDS.map((slug, index) => [slug, index]),
);

function compareBrandsForDagestan(a: BrandDto, b: BrandDto): number {
  const aRank = DAGESTAN_CHINESE_RANK.get(a.slug);
  const bRank = DAGESTAN_CHINESE_RANK.get(b.slug);
  if (aRank !== undefined || bRank !== undefined) {
    if (aRank === undefined) return 1;
    if (bRank === undefined) return -1;
    return aRank - bRank;
  }
  if (a.popular !== b.popular) return a.popular ? -1 : 1;
  if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
  return a.name.localeCompare(b.name, 'ru');
}

type Cached<T> = { items: T; etag: string };

function etagOf(payload: unknown): string {
  const hash = createHash('sha1').update(JSON.stringify(payload)).digest('base64url');
  return `W/"${hash}"`;
}

@Injectable()
export class CatalogService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CatalogCache) private readonly cache: CatalogCache,
  ) {}

  // [admin-catalog] После ручного изменения справочников сбрасываем закешированные
  // ответы: списки марок/моделей/поколений/комплектаций и автокомплит. Гео-кеши
  // (regions/cities) не трогаем — у гео-админки свой трек. In-memory снапшот
  // suggest сбрасываем здесь же (на других инстансах API он живёт максимум 5 мин).
  async invalidateCatalog(): Promise<void> {
    this.snapshot = null;
    await Promise.all([
      this.cache.delByPattern('catalog:brands:*'),
      this.cache.delByPattern('catalog:models:*'),
      this.cache.delByPattern('catalog:suggest:*'),
    ]);
  }

  async listBrands(regionIso?: string): Promise<Cached<BrandDto[]>> {
    const region = regionIso ?? 'RU-DA';
    const key = `catalog:brands:v2:${region}`;
    const cached = await this.cache.get<Cached<BrandDto[]>>(key);
    if (cached) return cached;

    const rows = await this.prisma.brand.findMany({
      orderBy: [{ popular: 'desc' }, { sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        slug: true,
        name: true,
        logoUrl: true,
        popular: true,
        sortOrder: true,
      },
    });
    const items: BrandDto[] = rows.map((b) => ({
      id: b.id,
      slug: b.slug,
      name: b.name,
      logoUrl: b.logoUrl,
      popular: b.popular,
      sortOrder: b.sortOrder,
    }));
    if (region === 'RU-DA') {
      items.sort(compareBrandsForDagestan);
    }
    const result: Cached<BrandDto[]> = { items, etag: etagOf(items) };
    await this.cache.set(key, result, TTL_LONG);
    return result;
  }

  async listModels(brandId: string): Promise<Cached<ModelDto[]>> {
    const brand = await this.prisma.brand.findUnique({
      where: { id: brandId },
      select: { id: true },
    });
    if (!brand) throw new NotFoundException('Brand not found');

    const key = `catalog:brands:${brandId}:models:v1`;
    const cached = await this.cache.get<Cached<ModelDto[]>>(key);
    if (cached) return cached;

    const rows = await this.prisma.model.findMany({
      where: { brandId },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        brandId: true,
        slug: true,
        name: true,
        bodyTypes: true,
      },
    });
    const items: ModelDto[] = rows.map((m) => ({
      id: m.id,
      brandId: m.brandId,
      slug: m.slug,
      name: m.name,
      bodyTypes: m.bodyTypes,
    }));
    const result: Cached<ModelDto[]> = { items, etag: etagOf(items) };
    await this.cache.set(key, result, TTL_LONG);
    return result;
  }

  async listGenerations(modelId: string): Promise<Cached<GenerationDto[]>> {
    const model = await this.prisma.model.findUnique({
      where: { id: modelId },
      select: { id: true },
    });
    if (!model) throw new NotFoundException('Model not found');

    const key = `catalog:models:${modelId}:generations:v1`;
    const cached = await this.cache.get<Cached<GenerationDto[]>>(key);
    if (cached) return cached;

    const rows = await this.prisma.generation.findMany({
      where: { modelId },
      orderBy: { yearStart: 'asc' },
      select: {
        id: true,
        modelId: true,
        name: true,
        yearStart: true,
        yearEnd: true,
        imageUrl: true,
      },
    });
    const items: GenerationDto[] = rows.map((g) => ({
      id: g.id,
      modelId: g.modelId,
      name: g.name,
      yearStart: g.yearStart,
      yearEnd: g.yearEnd,
      imageUrl: g.imageUrl,
    }));
    const result: Cached<GenerationDto[]> = { items, etag: etagOf(items) };
    await this.cache.set(key, result, TTL_LONG);
    return result;
  }

  async listTrimsByModel(modelId: string): Promise<Cached<TrimDto[]>> {
    const model = await this.prisma.model.findUnique({
      where: { id: modelId },
      select: { id: true },
    });
    if (!model) throw new NotFoundException('Model not found');

    const key = `catalog:models:${modelId}:trims:v1`;
    const cached = await this.cache.get<Cached<TrimDto[]>>(key);
    if (cached) return cached;

    const rows = await this.prisma.trim.findMany({
      where: { generation: { modelId } },
      orderBy: [
        { generation: { yearStart: 'asc' } },
        { engineVolume: 'asc' },
        { enginePower: 'asc' },
      ],
      select: {
        id: true,
        generationId: true,
        name: true,
        enginePower: true,
        engineVolume: true,
        fuelType: true,
        transmission: true,
        drive: true,
        generation: { select: { name: true } },
      },
    });
    const items: TrimDto[] = rows.map((t) => ({
      id: t.id,
      generationId: t.generationId,
      generationName: t.generation.name,
      name: t.name,
      enginePower: t.enginePower,
      engineVolume: t.engineVolume,
      fuelType: t.fuelType,
      transmission: t.transmission,
      drive: t.drive,
    }));
    const result: Cached<TrimDto[]> = { items, etag: etagOf(items) };
    await this.cache.set(key, result, TTL_LONG);
    return result;
  }

  async listRegions(): Promise<Cached<RegionDto[]>> {
    const key = 'catalog:regions:v2';
    const cached = await this.cache.get<Cached<RegionDto[]>>(key);
    if (cached) return cached;

    // [W1] priorityWeight DESC, name ASC:
    // Дагестан=100 → Чечня=99 → Ингушетия=98 → остальной СКФО=95 → МСК=90 →
    // СПб=89 → Татарстан=85 → прочие=0 (алфавит).
    const rows = await this.prisma.region.findMany({
      orderBy: [{ priorityWeight: 'desc' }, { name: 'asc' }],
      select: { id: true, iso: true, name: true, priorityWeight: true },
    });
    const items: RegionDto[] = rows;
    const result: Cached<RegionDto[]> = { items, etag: etagOf(items) };
    await this.cache.set(key, result, TTL_LONG);
    return result;
  }

  async listCities(regionId: string): Promise<Cached<CityDto[]>> {
    const region = await this.prisma.region.findUnique({
      where: { id: regionId },
      select: { id: true },
    });
    if (!region) throw new NotFoundException('Region not found');

    const key = `catalog:regions:${regionId}:cities:v2`;
    const cached = await this.cache.get<Cached<CityDto[]>>(key);
    if (cached) return cached;

    const rows = await this.prisma.city.findMany({
      where: { regionId },
      orderBy: [{ popular: 'desc' }, { name: 'asc' }],
      select: {
        id: true,
        regionId: true,
        name: true,
        type: true,
        population: true,
        lat: true,
        lng: true,
        popular: true,
      },
    });
    const items: CityDto[] = rows;
    const result: Cached<CityDto[]> = { items, etag: etagOf(items) };
    await this.cache.set(key, result, TTL_LONG);
    return result;
  }

  // Ближайший город к координатам браузера. Считаем haversine в Postgres,
  // чтобы не тянуть 1600 городов в приложение; результат кэшируем по сетке ~100 м.
  async nearestCity(
    lat: number,
    lng: number,
  ): Promise<{
    result: {
      city: CityDto;
      regionName: string;
      regionIso: string;
      distanceKm: number;
    };
    etag: string;
  }> {
    const cacheKey = `catalog:cities:nearest:v1:${lat.toFixed(3)}:${lng.toFixed(3)}`;
    const cached = await this.cache.get<{
      result: { city: CityDto; regionName: string; regionIso: string; distanceKm: number };
      etag: string;
    }>(cacheKey);
    if (cached) return cached;

    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        regionId: string;
        name: string;
        type: string;
        population: number | null;
        lat: number;
        lng: number;
        popular: boolean;
        regionName: string;
        regionIso: string;
        distanceKm: number;
      }>
    >`
      SELECT
        c."id", c."regionId", c."name", c."type"::text AS "type",
        c."population", c."lat", c."lng", c."popular",
        r."name" AS "regionName", r."iso" AS "regionIso",
        6371 * acos(
          GREATEST(-1, LEAST(1,
            cos(radians(${lat})) * cos(radians(c."lat")) *
            cos(radians(c."lng") - radians(${lng})) +
            sin(radians(${lat})) * sin(radians(c."lat"))
          ))
        ) AS "distanceKm"
      FROM "City" c
      JOIN "Region" r ON r."id" = c."regionId"
      ORDER BY "distanceKm" ASC
      LIMIT 1
    `;

    const row = rows[0];
    if (!row) throw new NotFoundException('City not found');
    const result = {
      city: {
        id: row.id,
        regionId: row.regionId,
        name: row.name,
        type: row.type as CityDto['type'],
        population: row.population,
        lat: row.lat,
        lng: row.lng,
        popular: row.popular,
      } satisfies CityDto,
      regionName: row.regionName,
      regionIso: row.regionIso,
      distanceKm: Math.round(row.distanceKm * 10) / 10,
    };
    const payload = { result, etag: etagOf(result) };
    await this.cache.set(cacheKey, payload, TTL_LONG);
    return payload;
  }

  // [W1] Autocomplete-поиск населённых пунктов по подстроке. Сортировка:
  // 1) совпадения от начала имени (name ILIKE 'q%') — максимальный приоритет,
  // 2) подстрока (name ILIKE '%q%') — fallback,
  // 3) similarity (pg_trgm) — тонкая сортировка внутри групп,
  // 4) popular DESC, name ASC — стабильный tie-break.
  async searchCities(
    q: string,
    regionId: string | undefined,
    limit: number,
  ): Promise<Cached<CityDto[]>> {
    const trimmed = q.trim();
    if (trimmed.length === 0) return { items: [], etag: etagOf([]) };

    const safeLimit = Math.min(Math.max(limit, 1), 50);
    const cacheKey = `catalog:cities:search:v1:${regionId ?? 'all'}:${safeLimit}:${trimmed.toLowerCase()}`;
    const cached = await this.cache.get<Cached<CityDto[]>>(cacheKey);
    if (cached) return cached;

    const like = `%${trimmed.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    const prefixLike = `${trimmed.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

    const rows = regionId
      ? await this.prisma.$queryRaw<
          Array<{
            id: string;
            regionId: string;
            name: string;
            type: string;
            population: number | null;
            lat: number;
            lng: number;
            popular: boolean;
          }>
        >`
          SELECT
            c."id",
            c."regionId",
            c."name",
            c."type"::text AS "type",
            c."population",
            c."lat",
            c."lng",
            c."popular"
          FROM "City" c
          WHERE c."regionId" = ${regionId}
            AND c."name" ILIKE ${like}
          ORDER BY
            (CASE WHEN c."name" ILIKE ${prefixLike} THEN 0 ELSE 1 END) ASC,
            similarity(c."name", ${trimmed}) DESC,
            c."popular" DESC,
            c."name" ASC
          LIMIT ${safeLimit}
        `
      : await this.prisma.$queryRaw<
          Array<{
            id: string;
            regionId: string;
            name: string;
            type: string;
            population: number | null;
            lat: number;
            lng: number;
            popular: boolean;
          }>
        >`
          SELECT
            c."id",
            c."regionId",
            c."name",
            c."type"::text AS "type",
            c."population",
            c."lat",
            c."lng",
            c."popular"
          FROM "City" c
          WHERE c."name" ILIKE ${like}
          ORDER BY
            (CASE WHEN c."name" ILIKE ${prefixLike} THEN 0 ELSE 1 END) ASC,
            similarity(c."name", ${trimmed}) DESC,
            c."popular" DESC,
            c."name" ASC
          LIMIT ${safeLimit}
        `;

    const items: CityDto[] = rows.map((r) => ({
      id: r.id,
      regionId: r.regionId,
      name: r.name,
      type: r.type as CityDto['type'],
      population: r.population,
      lat: r.lat,
      lng: r.lng,
      popular: r.popular,
    }));
    const result: Cached<CityDto[]> = { items, etag: etagOf(items) };
    await this.cache.set(cacheKey, result, TTL_SUGGEST);
    return result;
  }

  async listCategories(): Promise<Cached<CategoryDto[]>> {
    const key = 'catalog:categories:v1';
    const cached = await this.cache.get<Cached<CategoryDto[]>>(key);
    if (cached) return cached;

    const rows = await this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        parentId: true,
        slug: true,
        name: true,
        iconUrl: true,
        isActive: true,
        sortOrder: true,
      },
    });
    const items: CategoryDto[] = rows;
    const result: Cached<CategoryDto[]> = { items, etag: etagOf(items) };
    await this.cache.set(key, result, TTL_LONG);
    return result;
  }

  // [W3] Популярные марки для главной. Группируем опубликованные объявления
  // по brandId, сортируем по count DESC, джойним с Brand для отображаемых
  // полей. Марки без объявлений в PUBLISHED не попадают — не засоряем сетку.
  async listPopularBrands(limit: number): Promise<Cached<BrandPopularDto[]>> {
    const safeLimit = Math.min(Math.max(limit, 1), 50);
    const key = `catalog:brands:popular:v1:${safeLimit}`;
    const cached = await this.cache.get<Cached<BrandPopularDto[]>>(key);
    if (cached) return cached;

    const grouped = await this.prisma.listing.groupBy({
      by: ['brandId'],
      where: { status: 'PUBLISHED', deletedAt: null, brandId: { not: null } },
      _count: { _all: true },
      orderBy: { _count: { brandId: 'desc' } },
      take: safeLimit,
    });

    const brandIds = grouped
      .map((g) => g.brandId)
      .filter((id): id is string => typeof id === 'string');

    const brands = brandIds.length
      ? await this.prisma.brand.findMany({
          where: { id: { in: brandIds } },
          select: { id: true, slug: true, name: true, logoUrl: true },
        })
      : [];
    const brandById = new Map(brands.map((b) => [b.id, b]));

    const items: BrandPopularDto[] = [];
    for (const row of grouped) {
      if (!row.brandId) continue;
      const brand = brandById.get(row.brandId);
      if (!brand) continue;
      items.push({
        id: brand.id,
        slug: brand.slug,
        name: brand.name,
        logoUrl: brand.logoUrl,
        listingCount: row._count._all,
      });
    }

    const result: Cached<BrandPopularDto[]> = { items, etag: etagOf(items) };
    await this.cache.set(key, result, TTL_POPULAR);
    return result;
  }

  // [W3] Популярные города. Опционально фильтруем по ISO региона (RU-DA —
  // Дагестан по умолчанию). Без фильтра — топ по всей стране.
  async listPopularCities(
    regionIso: string | undefined,
    limit: number,
  ): Promise<Cached<CityPopularDto[]>> {
    const safeLimit = Math.min(Math.max(limit, 1), 50);
    const key = `catalog:cities:popular:v1:${regionIso ?? 'all'}:${safeLimit}`;
    const cached = await this.cache.get<Cached<CityPopularDto[]>>(key);
    if (cached) return cached;

    const regionFilterId = regionIso
      ? ((
          await this.prisma.region.findUnique({
            where: { iso: regionIso },
            select: { id: true },
          })
        )?.id ?? null)
      : null;

    if (regionIso && !regionFilterId) {
      const empty: CityPopularDto[] = [];
      const result: Cached<CityPopularDto[]> = { items: empty, etag: etagOf(empty) };
      await this.cache.set(key, result, TTL_POPULAR);
      return result;
    }

    const grouped = await this.prisma.listing.groupBy({
      by: ['cityId'],
      where: {
        status: 'PUBLISHED',
        deletedAt: null,
        ...(regionFilterId ? { regionId: regionFilterId } : {}),
      },
      _count: { _all: true },
      orderBy: { _count: { cityId: 'desc' } },
      take: safeLimit,
    });

    const cityIds = grouped.map((g) => g.cityId);
    const cities = cityIds.length
      ? await this.prisma.city.findMany({
          where: { id: { in: cityIds } },
          select: {
            id: true,
            name: true,
            regionId: true,
            region: { select: { name: true, iso: true } },
          },
        })
      : [];
    const cityById = new Map(cities.map((c) => [c.id, c]));

    const items: CityPopularDto[] = [];
    for (const row of grouped) {
      const city = cityById.get(row.cityId);
      if (!city) continue;
      items.push({
        id: city.id,
        name: city.name,
        regionId: city.regionId,
        regionName: city.region.name,
        regionIso: city.region.iso,
        listingCount: row._count._all,
      });
    }

    const result: Cached<CityPopularDto[]> = { items, etag: etagOf(items) };
    await this.cache.set(key, result, TTL_POPULAR);
    return result;
  }

  // [W3] Счётчики по активным категориям — для плиток «Новые / С пробегом».
  async listCategoryCounts(): Promise<Cached<CategoryCountDto[]>> {
    const key = 'catalog:categories:counts:v1';
    const cached = await this.cache.get<Cached<CategoryCountDto[]>>(key);
    if (cached) return cached;

    const categories = await this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, slug: true, name: true },
    });

    const grouped = categories.length
      ? await this.prisma.listing.groupBy({
          by: ['categoryId'],
          where: {
            status: 'PUBLISHED',
            deletedAt: null,
            categoryId: { in: categories.map((c) => c.id) },
          },
          _count: { _all: true },
        })
      : [];
    const countByCategoryId = new Map(grouped.map((g) => [g.categoryId, g._count._all]));

    const items: CategoryCountDto[] = categories.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      listingCount: countByCategoryId.get(c.id) ?? 0,
    }));

    const result: Cached<CategoryCountDto[]> = { items, etag: etagOf(items) };
    await this.cache.set(key, result, TTL_POPULAR);
    return result;
  }

  // [smart-search] Каталог маленький (50 марок, ~440 моделей, ~1700 городов),
  // поэтому подсказки считаются в памяти по снапшоту. Это даёт полноценный
  // фаззи-матч по латинице/кириллице и транслиту, который в SQL не выразить:
  // триграммы на коротких словах бесполезны ('kamri' vs 'Camry' = 0.09).
  private snapshot: { loadedAt: number; entries: SuggestEntry[] } | null = null;

  private async loadSuggestEntries(): Promise<SuggestEntry[]> {
    const ttlMs = 5 * 60 * 1000;
    if (this.snapshot && Date.now() - this.snapshot.loadedAt < ttlMs) {
      return this.snapshot.entries;
    }

    const [brands, models, cities] = await Promise.all([
      this.prisma.brand.findMany({ select: { id: true, name: true, popular: true } }),
      this.prisma.model.findMany({
        select: { id: true, name: true, brandId: true, brand: { select: { name: true } } },
      }),
      this.prisma.city.findMany({
        select: {
          id: true,
          name: true,
          popular: true,
          regionId: true,
          region: { select: { name: true } },
        },
      }),
    ]);

    const entries: SuggestEntry[] = [];
    for (const b of brands) {
      entries.push({
        type: 'BRAND',
        id: b.id,
        label: b.name,
        secondaryLabel: null,
        weight: 200 + (b.popular ? 40 : 0),
      });
    }
    for (const m of models) {
      entries.push({
        type: 'MODEL',
        id: m.id,
        label: `${m.brand.name} ${m.name}`,
        secondaryLabel: m.brand.name,
        extraNames: [m.name],
        brandId: m.brandId,
        modelId: m.id,
        weight: 100,
      });
    }
    for (const c of cities) {
      entries.push({
        type: 'CITY',
        id: c.id,
        label: c.name,
        secondaryLabel: c.region.name,
        regionId: c.regionId,
        weight: c.popular ? 20 : 0,
      });
    }

    this.snapshot = { loadedAt: Date.now(), entries };
    return entries;
  }

  async suggest(
    q: string,
    types: ReadonlyArray<'BRAND' | 'MODEL' | 'CITY'> | undefined,
  ): Promise<{
    items: SuggestItem[];
    etag: string;
  }> {
    const trimmed = q.trim();
    if (trimmed.length === 0) return { items: [], etag: etagOf([]) };

    const wantedTypes =
      types && types.length > 0 ? new Set(types) : new Set(['BRAND', 'MODEL', 'CITY'] as const);

    const cacheKey = `catalog:suggest:v3:${[...wantedTypes].sort().join(',')}:${trimmed.toLowerCase()}`;
    const cached = await this.cache.get<{ items: SuggestItem[]; etag: string }>(cacheKey);
    if (cached) return cached;

    const entries = await this.loadSuggestEntries();
    const pool = entries.filter((e) => wantedTypes.has(e.type));
    const ranked = rankSuggestions(pool, trimmed, 10);

    const items: SuggestItem[] = ranked.map((item) => ({
      type: item.type,
      id: item.id,
      label: item.label,
      secondaryLabel: item.secondaryLabel,
      ...(item.brandId ? { brandId: item.brandId } : {}),
      ...(item.modelId ? { modelId: item.modelId } : {}),
      ...(item.regionId ? { regionId: item.regionId } : {}),
    }));

    const result = { items, etag: etagOf(items) };
    await this.cache.set(cacheKey, result, TTL_SUGGEST);
    return result;
  }
}

export type CatalogCacheKind =
  | 'brands'
  | 'models'
  | 'generations'
  | 'regions'
  | 'cities'
  | 'categories';
