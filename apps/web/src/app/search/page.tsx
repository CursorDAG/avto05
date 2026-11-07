import type { BrandDto, CategoryDto, ListingListItem, RegionDto } from '@avto05/types';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';

import { SearchPageClient } from './_components/SearchPageClient';
import { filtersToQueryParams, parseSearchFilters } from './_lib/filters';
import { shouldUseSmartSearch } from './_lib/searchMode';

import { CITY_COOKIE, DEFAULT_CITY, parseCityCookie } from '@/lib/city';
import { publicEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ searchParams }: SearchPageProps): Promise<Metadata> {
  const resolved = await searchParams;
  const filters = parseSearchFilters(resolved);

  // Динамический title на основе фильтров
  const titleParts: string[] = [];

  if (filters.brandId) {
    const brandsRes = await fetchJson<ItemsResponse<BrandDto>>('/catalog/brands');
    const brand = brandsRes?.items.find((b) => b.id === filters.brandId);
    if (brand) titleParts.push(brand.name);
  }

  if (filters.regionId) {
    const regionsRes = await fetchJson<ItemsResponse<RegionDto>>('/catalog/regions');
    const region = regionsRes?.items.find((r) => r.id === filters.regionId);
    if (region) titleParts.push(`в ${region.name}`);
  }

  const title =
    titleParts.length > 0
      ? `${titleParts.filter(Boolean).join(' ')} — объявления`
      : 'Поиск объявлений';

  const description =
    titleParts.length > 0
      ? `Купить ${titleParts.filter(Boolean).join(' ')}. Актуальные объявления от частных лиц и дилеров на Avto05.ru`
      : 'Найдите автомобиль по вашим параметрам: марка, модель, год, цена, регион. Актуальные объявления от частных лиц и дилеров.';

  return {
    title,
    description,
    alternates: { canonical: '/search' },
    openGraph: {
      title: `${title} | Avto05.ru`,
      description,
      url: `${publicEnv.NEXT_PUBLIC_SITE_URL}/search`,
      type: 'website',
      images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'Avto05.ru' }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | Avto05.ru`,
      description,
      images: ['/og-image.png'],
    },
  };
}

const apiBase = publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '').replace(
  'http://localhost',
  'http://127.0.0.1',
);

interface ItemsResponse<T> {
  items: T[];
}

interface ListingListResponse {
  items: ListingListItem[];
  page: { nextCursor: string | null; limit: number };
}

interface SmartSearchResponse {
  intent: {
    text: string | null;
    year: number | null;
    brand: { id: string; name: string } | null;
    model: { id: string; name: string; brandId: string } | null;
    city: { id: string; name: string } | null;
  };
  match:
    | 'EXACT'
    | 'OTHER_YEAR'
    | 'OTHER_MODEL'
    | 'OTHER_CITY'
    | 'OTHER_BRAND'
    | 'TEXT_ONLY'
    | 'NOTHING';
  nearbyCities: Array<{ id: string; name: string; distanceKm: number }>;
  items: ListingListItem[];
}

async function fetchJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${apiBase}${path}`, {
      cache: 'no-store',
      headers: { accept: 'application/json' },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function buildListingsQuery(params: Record<string, string | number | boolean | string[]>): string {
  const out: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) {
      for (const v of value) {
        if (v === undefined || v === null || v === '') continue;
        out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
      }
      continue;
    }
    if (typeof value === 'boolean') {
      out.push(`${encodeURIComponent(key)}=${value ? 'true' : 'false'}`);
      continue;
    }
    out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return out.length ? `?${out.join('&')}` : '';
}

interface SearchPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const resolved = await searchParams;
  const filters = parseSearchFilters(resolved);
  const queryParams = filtersToQueryParams(filters);

  // Каскадный /listings/smart ослабляет запрос и не умеет держать явные
  // фильтры (город, цена, марка…), поэтому он уместен только для «чистого»
  // текста. Всё остальное идёт в обычный /listings: сервер применяет q и
  // фильтры одновременно. Логика общая с клиентом — shouldUseSmartSearch.
  const smartQuery = shouldUseSmartSearch(filters) ? filters.q : undefined;
  const smartRes = smartQuery
    ? await fetchJson<SmartSearchResponse>(
        `/listings/smart?q=${encodeURIComponent(smartQuery)}&limit=${queryParams.limit ?? 24}`,
      )
    : null;

  const cookieStore = await cookies();
  const regionIso =
    parseCityCookie(cookieStore.get(CITY_COOKIE)?.value).regionIso ?? DEFAULT_CITY.regionIso;

  const [listingsRes, regionsRes, brandsRes, categoriesRes] = await Promise.all([
    smartRes
      ? Promise.resolve(null)
      : fetchJson<ListingListResponse>(`/listings${buildListingsQuery(queryParams as never)}`),
    fetchJson<ItemsResponse<RegionDto>>('/catalog/regions'),
    fetchJson<ItemsResponse<BrandDto>>(
      `/catalog/brands?regionIso=${encodeURIComponent(regionIso ?? 'RU-DA')}`,
    ),
    fetchJson<ItemsResponse<CategoryDto>>('/catalog/categories'),
  ]);

  return (
    <SearchPageClient
      initialFilters={filters}
      initialListings={smartRes?.items ?? listingsRes?.items ?? []}
      initialNextCursor={smartRes ? null : (listingsRes?.page.nextCursor ?? null)}
      initialSmart={smartRes ? { match: smartRes.match, intent: smartRes.intent } : null}
      initialError={smartRes === null && listingsRes === null}
      regions={regionsRes?.items ?? []}
      brands={brandsRes?.items ?? []}
      categories={categoriesRes?.items ?? []}
    />
  );
}
