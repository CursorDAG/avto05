// [smart-search] Каскадный поиск с гео-приоритетом.
//
// Пользователь пишет «приора 2012» или «махачкала приора 2012» — это не строка
// для полнотекста, а набор намерений: модель + год + город. Строгий фильтр по
// всем трём сразу почти всегда даёт пусто, поэтому запрос ослабляется ступенями:
//
//   1. город + модель + год      (всё, что просили)
//   2. город + модель            (год не важен)
//   3. город + марка             (модель не важна — «другие лады»)
//   4. рядом(город) + модель     (Каспийск, Манас, … по удалённости)
//   5. рядом(город) + марка
//   6. модель по стране
//   7. марка по стране
//   8. оставшийся текст по стране
//
// Первая непустая ступень и отдаётся, вместе с пометкой, что именно ослабили.

import type { ListingListItem } from '@avto05/types';
import { normalizeSearchText, reverseTransliterate, transliterateRu } from '@avto05/validators';
import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service.js';

import { mapListingToListItem, type ListingWithPhotos } from './listings.mapper.js';

export type SmartMatch =
  | 'EXACT'
  | 'OTHER_YEAR'
  | 'OTHER_MODEL'
  | 'OTHER_CITY'
  | 'OTHER_BRAND'
  | 'TEXT_ONLY'
  | 'NOTHING';

export interface SmartIntent {
  text: string | null;
  year: number | null;
  brand: { id: string; name: string } | null;
  model: { id: string; name: string; brandId: string } | null;
  city: { id: string; name: string } | null;
}

export interface SmartResult {
  intent: SmartIntent;
  match: SmartMatch;
  nearbyCities: Array<{ id: string; name: string; distanceKm: number }>;
  items: ListingListItem[];
}

interface CatalogBrand {
  id: string;
  name: string;
}
interface CatalogModel {
  id: string;
  name: string;
  brandId: string;
  brandName: string;
}
interface CatalogCity {
  id: string;
  name: string;
  lat: number;
  lng: number;
}

const YEAR_MIN = 1950;
const YEAR_RE = /\b(19[5-9]\d|20\d{2})\b/g;
const SNAPSHOT_TTL_MS = 5 * 60 * 1000;

function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const lat1 = (aLat * Math.PI) / 180;
  const lat2 = (bLat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Ключи сравнения названия: оригинал, латиница и обратная кириллица.
 * Без обратной транслитерации «приора» никогда не совпадёт с «Priora».
 */
function keysOf(name: string): string[] {
  const n = normalizeSearchText(name);
  if (!n) return [];
  return Array.from(
    new Set([n, transliterateRu(n), reverseTransliterate(n).replace(/\s+/g, ' ').trim()]),
  );
}

function matchesName(queryKey: string, name: string): boolean {
  return keysOf(name).some((k) => k === queryKey || k.startsWith(queryKey));
}

@Injectable()
export class SmartSearchService {
  private snapshot: {
    loadedAt: number;
    brands: CatalogBrand[];
    models: CatalogModel[];
    cities: CatalogCity[];
  } | null = null;

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private async catalog(): Promise<NonNullable<SmartSearchService['snapshot']>> {
    if (this.snapshot && Date.now() - this.snapshot.loadedAt < SNAPSHOT_TTL_MS) {
      return this.snapshot;
    }
    const [brands, models, cities] = await Promise.all([
      this.prisma.brand.findMany({ select: { id: true, name: true } }),
      this.prisma.model.findMany({
        select: { id: true, name: true, brandId: true, brand: { select: { name: true } } },
      }),
      this.prisma.city.findMany({ select: { id: true, name: true, lat: true, lng: true } }),
    ]);
    this.snapshot = {
      loadedAt: Date.now(),
      brands,
      models: models.map((m) => ({
        id: m.id,
        name: m.name,
        brandId: m.brandId,
        brandName: m.brand.name,
      })),
      cities,
    };
    return this.snapshot;
  }

  /**
   * Разбирает свободный текст на намерения. Жадно выкусывает самые длинные
   * совпадения (3 → 1 слово), чтобы «лэнд крузер» не распался на «лэнд» + «крузер».
   */
  async parseIntent(raw: string): Promise<SmartIntent> {
    const { brands, models, cities } = await this.catalog();
    const intent: SmartIntent = { text: null, year: null, brand: null, model: null, city: null };

    let rest = raw.trim();

    const maxYear = new Date().getFullYear() + 1;
    const years = Array.from(rest.matchAll(YEAR_RE))
      .map((m) => Number(m[0]))
      .filter((y) => y >= YEAR_MIN && y <= maxYear);
    if (years.length > 0) {
      intent.year = years[0]!;
      rest = rest.replace(YEAR_RE, ' ').replace(/\s+/g, ' ').trim();
    }

    const tokens = rest.split(' ').filter(Boolean);
    const consumed = new Array<boolean>(tokens.length).fill(false);

    const tryNgram = (size: number): void => {
      for (let i = 0; i + size <= tokens.length; i += 1) {
        if (consumed.slice(i, i + size).some(Boolean)) continue;
        const phrase = tokens.slice(i, i + size).join(' ');
        const key = normalizeSearchText(phrase);
        if (!key) continue;
        const keyVariants = [
          key,
          transliterateRu(key),
          reverseTransliterate(key).replace(/\s+/g, ' ').trim(),
        ];

        if (!intent.model) {
          const model = models.find((m) => keyVariants.some((k) => matchesName(k, m.name)));
          if (model && (!intent.brand || model.brandId === intent.brand.id)) {
            intent.model = { id: model.id, name: model.name, brandId: model.brandId };
            for (let k = i; k < i + size; k += 1) consumed[k] = true;
            continue;
          }
        }
        if (!intent.brand) {
          const brand = brands.find((b) => keyVariants.some((k) => matchesName(k, b.name)));
          if (brand) {
            intent.brand = { id: brand.id, name: brand.name };
            for (let k = i; k < i + size; k += 1) consumed[k] = true;
            continue;
          }
        }
        if (!intent.city) {
          const city = cities.find((c) => keyVariants.some((k) => matchesName(k, c.name)));
          if (city) {
            intent.city = { id: city.id, name: city.name };
            for (let k = i; k < i + size; k += 1) consumed[k] = true;
          }
        }
      }
    };

    for (const size of [3, 2, 1]) tryNgram(size);

    if (intent.model && !intent.brand) {
      const model = models.find((m) => m.id === intent.model!.id);
      const brand = model ? brands.find((b) => b.id === model.brandId) : undefined;
      if (brand) intent.brand = { id: brand.id, name: brand.name };
    }

    const leftover = tokens
      .filter((_, i) => !consumed[i])
      .join(' ')
      .trim();
    intent.text = leftover.length > 0 ? leftover : null;

    return intent;
  }

  /**
   * Города в порядке удалённости от заданного. Берём только те, где реально
   * есть опубликованные объявления, иначе в «рядом» попадают деревни без
   * предложений (Новокули, Альбурикент) и выдача выглядит случайной.
   */
  private async citiesByDistance(
    cityId: string,
  ): Promise<Array<{ id: string; name: string; distanceKm: number }>> {
    const { cities } = await this.catalog();
    const origin = cities.find((c) => c.id === cityId);
    if (!origin) return [];

    const withListings = await this.prisma.listing.groupBy({
      by: ['cityId'],
      where: { status: 'PUBLISHED', deletedAt: null },
    });
    const hasListings = new Set(withListings.map((r) => r.cityId));

    return cities
      .filter((c) => hasListings.has(c.id))
      .map((c) => ({
        id: c.id,
        name: c.name,
        distanceKm: Math.round(haversineKm(origin.lat, origin.lng, c.lat, c.lng)),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }

  private baseWhere(): Prisma.ListingWhereInput {
    return { status: 'PUBLISHED', deletedAt: null };
  }

  private async run(where: Prisma.ListingWhereInput, take: number): Promise<ListingWithPhotos[]> {
    return this.prisma.listing.findMany({
      where,
      include: { photos: true, promotions: true },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
      take,
    });
  }

  async search(rawQuery: string, limit: number): Promise<SmartResult> {
    const intent = await this.parseIntent(rawQuery);
    const take = Math.min(limit, 50);

    const yearWhere = intent.year !== null ? { year: { gte: intent.year, lte: intent.year } } : {};
    const modelWhere = intent.model ? { modelId: intent.model.id } : {};
    const brandWhere = intent.brand ? { brandId: intent.brand.id } : {};
    const cityWhere = intent.city ? { cityId: intent.city.id } : {};

    const steps: Array<{ match: SmartMatch; where: Prisma.ListingWhereInput }> = [];

    if (intent.model && intent.city) {
      if (intent.year !== null) {
        steps.push({
          match: 'EXACT',
          where: { ...this.baseWhere(), ...modelWhere, ...cityWhere, ...yearWhere },
        });
      }
      steps.push({
        match: 'OTHER_YEAR',
        where: { ...this.baseWhere(), ...modelWhere, ...cityWhere },
      });
    }
    if (intent.brand && intent.city) {
      steps.push({
        match: 'OTHER_MODEL',
        where: { ...this.baseWhere(), ...brandWhere, ...cityWhere },
      });
    }
    if (intent.model && !intent.city && intent.year !== null) {
      steps.push({
        match: 'EXACT',
        where: { ...this.baseWhere(), ...modelWhere, ...yearWhere },
      });
      steps.push({ match: 'OTHER_YEAR', where: { ...this.baseWhere(), ...modelWhere } });
    }
    if (intent.model && !intent.city && intent.year === null) {
      steps.push({ match: 'EXACT', where: { ...this.baseWhere(), ...modelWhere } });
    }

    // «Модель где угодно» имеет смысл только если город был в запросе —
    // иначе это дубль шага OTHER_YEAR/EXACT выше.
    if (intent.model && intent.city) {
      steps.push({ match: 'OTHER_CITY', where: { ...this.baseWhere(), ...modelWhere } });
    }
    if (intent.brand) {
      steps.push({ match: 'OTHER_BRAND', where: { ...this.baseWhere(), ...brandWhere } });
    }
    if (intent.text) {
      const raw = intent.text;
      const latin = normalizeSearchText(raw);
      const terms = Array.from(new Set([raw, latin, transliterateRu(latin)].filter(Boolean)));
      steps.push({
        match: 'TEXT_ONLY',
        where: {
          ...this.baseWhere(),
          OR: terms.flatMap((term) => [
            { title: { contains: term, mode: 'insensitive' as const } },
            { description: { contains: term, mode: 'insensitive' as const } },
            { brandName: { contains: term, mode: 'insensitive' as const } },
            { modelName: { contains: term, mode: 'insensitive' as const } },
          ]),
        },
      });
    }

    // «сперва с махачкалы, а потом по отдалению»: когда город задан,
    // упорядочиваем выдачу по расстоянию до него на каждом шаге ослабления.
    const distanceByCity = new Map<string, number>();
    let nearbyCities: Array<{ id: string; name: string; distanceKm: number }> = [];
    if (intent.city) {
      nearbyCities = await this.citiesByDistance(intent.city.id);
      for (const c of nearbyCities) distanceByCity.set(c.id, c.distanceKm);
    }

    for (const step of steps) {
      const rows = await this.run(step.where, intent.city ? take * 3 : take);
      if (rows.length === 0) continue;

      if (intent.city) {
        rows.sort((a, b) => {
          const da = distanceByCity.get(a.cityId) ?? Number.MAX_SAFE_INTEGER;
          const db = distanceByCity.get(b.cityId) ?? Number.MAX_SAFE_INTEGER;
          if (da !== db) return da - db;
          return (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0);
        });
      }
      const sliced = rows.slice(0, take);

      // В ответе — только города, которые реально попали в выдачу, по порядку.
      const seen = new Set<string>();
      const citiesInResult: Array<{ id: string; name: string; distanceKm: number }> = [];
      for (const row of sliced) {
        if (seen.has(row.cityId)) continue;
        seen.add(row.cityId);
        const known = nearbyCities.find((c) => c.id === row.cityId);
        citiesInResult.push({
          id: row.cityId,
          name: row.cityName,
          distanceKm: known?.distanceKm ?? 0,
        });
      }

      return {
        intent,
        match: step.match,
        nearbyCities: citiesInResult,
        items: sliced.map((r) => mapListingToListItem(r)),
      };
    }

    return { intent, match: 'NOTHING', nearbyCities: [], items: [] };
  }
}
