import type {
  BrandDto,
  BrandPopularDto,
  CategoryCountDto,
  CategoryNodeDto,
  CityPopularDto,
  ListingListItem,
  RegionDto,
} from '@avto05/types';
import { Button } from '@avto05/ui';
import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { HomeBrandTile } from './_components/HomeBrandTile';
import { HomeCategoryTile } from './_components/HomeCategoryTile';
import { HomeCityChip } from './_components/HomeCityChip';
import { HomeListingCard } from './_components/HomeListingCard';
import { HomePartsSection } from './_components/HomePartsSection';
import { HomeSearch } from './_components/HomeSearch';
import { PersonalizedFeed } from './_components/PersonalizedFeed';

import { publicEnv } from '@/lib/env';
import {
  buildPersonalizedQuery,
  dedupById,
  deterministicShuffle,
} from '@/lib/personalization/buildPersonalizedQuery';
import {
  COOKIE_NAME as SEARCH_HISTORY_COOKIE,
  readSearchHistoryFromCookie,
} from '@/lib/personalization/searchHistory';

// [W3] 60s ISR — лента и счётчики обновляются через Next revalidate; API-слой
// дополнительно отдаёт Cache-Control для сетевого кеша.
export const revalidate = 60;

export const metadata: Metadata = {
  description:
    'Региональная доска объявлений: авто в Махачкале, Каспийске, Хасавюрте, Дербенте и по всему Дагестану. Прямые продавцы, 1600+ населённых пунктов.',
  alternates: { canonical: '/' },
};

// [W3] Node 19+ fetch резолвит `localhost` сначала в IPv6 (::1), а Fastify
// API слушает только 127.0.0.1 — замена делает серверный fetch надёжным в
// dev; на проде NEXT_PUBLIC_API_URL указывает на полный домен, замена no-op.
const apiBase = publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '').replace(
  'http://localhost',
  'http://127.0.0.1',
);
const DEFAULT_REGION_ISO = 'RU-DA';
const FRESH_LIMIT = 12;
const POPULAR_BRANDS_LIMIT = 12;
const POPULAR_CITIES_LIMIT = 12;
const PREFERRED_BRAND_ORDER = ['lada', 'changan', 'toyota', 'geely', 'li auto', 'li xiang', 'lixiang', 'лисян', 'zeekr'];
const HIDDEN_HOME_BRANDS = new Set(['honda', 'nissan', 'mazda', 'mitsubishi']);

function brandKey(name: string): string {
  return name.trim().toLowerCase().replace(/[()\s-]+/g, ' ');
}

function sortHomeBrands(items: BrandPopularDto[]): BrandPopularDto[] {
  return [...items].sort((a, b) => {
    const rank = (brand: BrandPopularDto) => {
      const keys = [brandKey(brand.name), brandKey(brand.slug)];
      const index = PREFERRED_BRAND_ORDER.findIndex((preferred) =>
        keys.includes(brandKey(preferred)),
      );
      return index === -1 ? PREFERRED_BRAND_ORDER.length : index;
    };
    return rank(a) - rank(b);
  });
}

interface ItemsResponse<T> {
  items: T[];
}

interface ListingListResponse {
  items: ListingListItem[];
  page: { nextCursor: string | null; limit: number };
}

async function fetchJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${apiBase}${path}`, {
      next: { revalidate },
      headers: { accept: 'application/json' },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const t = await getTranslations('home');

  const cookieStore = await cookies();
  const historyCookie = cookieStore.get(SEARCH_HISTORY_COOKIE)?.value ?? null;
  const history = readSearchHistoryFromCookie(historyCookie ? `${SEARCH_HISTORY_COOKIE}=${historyCookie}` : null);
  const personalized = buildPersonalizedQuery(history);
  const hasPersonalization = history.length > 0 && (Boolean(personalized.brandId) || Boolean(personalized.categoryId));

  const matchedQuery = hasPersonalization
    ? new URLSearchParams({
        ...(personalized.brandId ? { brandId: personalized.brandId } : {}),
        ...(personalized.categoryId ? { categoryId: personalized.categoryId } : {}),
        ...(personalized.priceFrom !== undefined ? { priceFrom: String(personalized.priceFrom) } : {}),
        ...(personalized.priceTo !== undefined ? { priceTo: String(personalized.priceTo) } : {}),
        sort: 'DATE_DESC',
        limit: '8',
      }).toString()
    : null;

  // [W3] Пять независимых источников — тянем параллельно. Ошибка отдельного
  // источника не должна ронять всю страницу (see fallbacks ниже).
  const [regionsRes, brandsRes, popularBrandsRes, popularCitiesRes, categoryCountsRes, freshRes, matchedRes, partsTreeRes, recentPartsRes] =
    await Promise.all([
      fetchJson<ItemsResponse<RegionDto>>('/catalog/regions'),
      fetchJson<ItemsResponse<BrandDto>>('/catalog/brands'),
      fetchJson<ItemsResponse<BrandPopularDto>>(`/catalog/brands/popular?limit=${POPULAR_BRANDS_LIMIT}`),
      fetchJson<ItemsResponse<CityPopularDto>>(
        `/catalog/cities/popular?regionIso=${DEFAULT_REGION_ISO}&limit=${POPULAR_CITIES_LIMIT}`,
      ),
      fetchJson<ItemsResponse<CategoryCountDto>>('/catalog/categories/counts'),
      fetchJson<ListingListResponse>(`/listings?limit=${FRESH_LIMIT}&sort=DATE_DESC`),
      matchedQuery ? fetchJson<ListingListResponse>(`/listings?${matchedQuery}`) : Promise.resolve(null),
      // [track-W13] Parts: дерево категорий + 5 свежих листингов запчастей.
      fetchJson<ItemsResponse<CategoryNodeDto>>('/categories'),
      fetchJson<ListingListResponse>('/listings?kind=PART&limit=5&sort=DATE_DESC'),
    ]);

  const regions = regionsRes?.items ?? [];
  const brands = brandsRes?.items ?? [];
  const popularBrands = (popularBrandsRes?.items ?? []).filter(
    (b) => b.listingCount > 0 && !HIDDEN_HOME_BRANDS.has(brandKey(b.name)),
  );
  const catalogBrands = brands.filter((b) => !HIDDEN_HOME_BRANDS.has(brandKey(b.name)));
  const catalogByKey = new Map(
    catalogBrands.flatMap((b) => [
      [brandKey(b.name), b] as const,
      [brandKey(b.slug), b] as const,
    ]),
  );
  const preferredBrands = PREFERRED_BRAND_ORDER.map((name) => catalogByKey.get(brandKey(name)))
    .filter((b): b is BrandDto => Boolean(b))
    .map((b) => ({ ...b, listingCount: popularBrands.find((p) => p.id === b.id)?.listingCount ?? 0 }));
  const otherCatalogBrands = catalogBrands
    .filter((b) => !preferredBrands.some((preferred) => preferred.id === b.id))
    .map((b) => ({ ...b, listingCount: popularBrands.find((p) => p.id === b.id)?.listingCount ?? 0 }));
  const virtualPreferredBrands: BrandPopularDto[] = [
    { id: 'home-lixiang', slug: 'lixiang', name: 'Li Xiang', logoUrl: null, popular: true, sortOrder: 0, listingCount: 0 },
    { id: 'home-zeekr', slug: 'zeekr', name: 'Zeekr', logoUrl: null, popular: true, sortOrder: 0, listingCount: 0 },
  ].filter((b) => !catalogByKey.has(brandKey(b.slug)));
  const brandTiles = sortHomeBrands(
    [...preferredBrands, ...virtualPreferredBrands, ...otherCatalogBrands, ...popularBrands]
      .filter((b, index, all) => all.findIndex((item) => item.id === b.id) === index)
      .slice(0, POPULAR_BRANDS_LIMIT),
  );
  const popularCities = popularCitiesRes?.items ?? [];
  const categoryCounts = categoryCountsRes?.items ?? [];
  const freshListings = freshRes?.items ?? [];
  const matchedListings = matchedRes?.items ?? [];
  const partsRoot = (partsTreeRes?.items ?? []).find((n) => n.slug === 'parts') ?? null;
  const recentParts = recentPartsRes?.items ?? [];

  // [2026-05-12] Компактная главная: только корневые категории (без подкатегорий)
  const mainCategories = categoryCounts.filter((c) => !c.slug.includes('/')).slice(0, 3);

  const showPersonalized = hasPersonalization && matchedListings.length > 0;
  let personalizedItems: ListingListItem[] = [];
  let matchedCount = 0;
  let freshExtraCount = 0;
  if (showPersonalized) {
    const dedupMatched = dedupById(matchedListings);
    matchedCount = dedupMatched.length;
    const seed = dedupMatched[0]?.id ?? 'default-seed';
    const shuffledMatched = deterministicShuffle(dedupMatched, seed);
    const remaining = Math.max(0, FRESH_LIMIT - shuffledMatched.length);
    const freshFiller = dedupById([
      ...freshListings,
    ]).filter((it) => !shuffledMatched.some((m) => m.id === it.id)).slice(0, remaining);
    freshExtraCount = freshFiller.length;
    personalizedItems = [...shuffledMatched, ...freshFiller].slice(0, FRESH_LIMIT);
  }

  const featuredCity = popularCities.find((c) => c.name === 'Махачкала');
  const otherCities = popularCities.filter((c) => c !== featuredCity);

  return (
    <>
      <div className="bg-gradient-to-b from-brand-red-50 to-white">
        <section className="container-content flex flex-col gap-4 py-8 sm:py-12">
          <div className="mx-auto max-w-2xl text-center">
            <h1 className="text-2xl font-bold tracking-tight text-neutral-900 sm:text-3xl">
              Авто в Дагестане и по всему СКФО
            </h1>
            <p className="mt-3 text-base text-neutral-600 sm:text-lg">
              Покупайте и продавайте машины и запчасти без посредников.
              Более 1600 населённых пунктов — от Махачкалы до Буйнакска.
            </p>
          </div>
          <HomeSearch regions={regions} brands={brands} defaultRegionIso={DEFAULT_REGION_ISO} />
          <div className="flex justify-center">
            <Button asChild variant="primary" size="lg">
              <Link href="/listing/new">
                Разместить объявление
              </Link>
            </Button>
          </div>
        </section>
      </div>

      {mainCategories.length > 0 ? (
        <section className="container-content py-3 sm:py-4">
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {mainCategories.map((c) => (
              <HomeCategoryTile key={c.id} category={c} />
            ))}
          </div>
        </section>
      ) : null}

      {popularCities.length > 0 ? (
        <section className="container-content py-4 sm:py-6">
          <div className="mb-3 flex items-end justify-between gap-4">
            <h2 className="text-lg font-semibold text-neutral-900 sm:text-xl">
              {t('cities.title')}
            </h2>
            <Link
              href="/search"
              className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-brand-red-600 hover:text-brand-red-700"
            >
              {t('cities.viewAll')}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {featuredCity ? (
              <HomeCityChip city={featuredCity} featured />
            ) : null}
            {otherCities.slice(0, 7).map((c) => (
              <HomeCityChip key={c.id} city={c} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="container-content py-4 sm:py-6">
        {showPersonalized ? (
          <PersonalizedFeed
            items={personalizedItems}
            matchedCount={matchedCount}
            freshCount={freshExtraCount}
          />
        ) : (
          <>
            <div className="mb-3 flex items-end justify-between gap-4">
              <h2 className="text-lg font-semibold text-neutral-900 sm:text-xl">
                Свежие объявления
              </h2>
              <Link
                href="/search"
                className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-brand-red-600 hover:text-brand-red-700"
              >
                {t('fresh.viewAll')}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
            {freshListings.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {freshListings.map((item, idx) => (
                  <HomeListingCard key={item.id} item={item} priority={idx < 2} />
                ))}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
                {t('fresh.empty')}
              </p>
            )}
          </>
        )}
      </section>

      {brandTiles.length > 0 ? (
        <section className="container-content py-4 sm:py-6">
          <div className="mb-3 flex items-end justify-between gap-4">
            <h2 className="text-lg font-semibold text-neutral-900 sm:text-xl">
              {t('brands.title')}
            </h2>
            <Link
              href="/search"
              className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-brand-red-600 hover:text-brand-red-700"
            >
              {t('brands.viewAll')}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0 md:grid-cols-6">
            {brandTiles.map((b) => (
              <HomeBrandTile key={b.id} brand={b} />
            ))}
          </div>
        </section>
      ) : null}

      <HomePartsSection partsRoot={partsRoot} recentParts={recentParts} />
    </>
  );
}
