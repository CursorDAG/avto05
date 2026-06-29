import type {
  BrandDto,
  CategoryDto,
  ListingListItem,
  RegionDto,
} from '@avto05/types';
import type { Metadata } from 'next';

import { SearchPageClient } from './_components/SearchPageClient';
import { filtersToQueryParams, parseSearchFilters } from './_lib/filters';

import { publicEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Поиск объявлений — Avto05.ru',
  alternates: { canonical: '/search' },
};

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

  const [listingsRes, regionsRes, brandsRes, categoriesRes] = await Promise.all([
    fetchJson<ListingListResponse>(
      `/listings${buildListingsQuery(queryParams as never)}`,
    ),
    fetchJson<ItemsResponse<RegionDto>>('/catalog/regions'),
    fetchJson<ItemsResponse<BrandDto>>('/catalog/brands'),
    fetchJson<ItemsResponse<CategoryDto>>('/catalog/categories'),
  ]);

  return (
    <SearchPageClient
      initialFilters={filters}
      initialListings={listingsRes?.items ?? []}
      initialNextCursor={listingsRes?.page.nextCursor ?? null}
      initialError={listingsRes === null}
      regions={regionsRes?.items ?? []}
      brands={brandsRes?.items ?? []}
      categories={categoriesRes?.items ?? []}
    />
  );
}
