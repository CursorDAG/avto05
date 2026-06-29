'use client';

import type { BrandDto, CategoryDto, ListingListItem, RegionDto } from '@avto05/types';
import { Button, cn } from '@avto05/ui';
import { ChevronRight, Filter, Loader2, SearchX, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  countActiveFilters,
  filtersToQueryParams,
  filtersToUrlSearchParams,
  parseSearchFilters,
  type SearchFilters as SearchFiltersType,
} from '../_lib/filters';

import { ActiveFiltersBadges } from './ActiveFiltersBadges';
import { PartsSearchFilters, KindToggle } from './PartsSearchFilters';
import { SearchFilters } from './SearchFilters';
import { SearchSortDropdown } from './SearchSortDropdown';

import { HomeListingCard } from '@/app/_components/HomeListingCard';
import { listingsApi, type ListingListResult } from '@/lib/api/listings';
import { useTrackSearchHistory } from '@/lib/personalization/useTrackSearchHistory';

interface SearchPageClientProps {
  initialFilters: SearchFiltersType;
  initialListings: ListingListItem[];
  initialNextCursor: string | null;
  initialError: boolean;
  regions: RegionDto[];
  brands: BrandDto[];
  categories: CategoryDto[];
}

export function SearchPageClient({
  initialFilters,
  initialListings,
  initialNextCursor,
  initialError,
  regions,
  brands,
  categories,
}: SearchPageClientProps) {
  const t = useTranslations('search');
  const router = useRouter();
  const urlParams = useSearchParams();

  const [filters, setFilters] = useState<SearchFiltersType>(initialFilters);
  const [items, setItems] = useState<ListingListItem[]>(initialListings);
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(initialError);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [region, setRegion] = useState<string | undefined>(initialFilters.regionId);

  const hydratedRef = useRef(false);
  const urlKey = urlParams?.toString() ?? '';

  useEffect(() => {
    // [W4] Skip первого рендера: SSR уже отдал initialListings с теми же фильтрами.
    if (!hydratedRef.current) {
      hydratedRef.current = true;
      return;
    }
    const parsed = parseSearchFilters(new URLSearchParams(urlKey));
    setFilters(parsed);
    const ctrl = new AbortController();
    setLoading(true);
    setError(false);
    listingsApi
      .list(filtersToQueryParams(parsed), { signal: ctrl.signal })
      .then((res: ListingListResult) => {
        setItems(res.items);
        setNextCursor(res.page.nextCursor);
      })
      .catch((e) => {
        if (ctrl.signal.aborted) return;
        setError(true);
         
        console.error('[search] fetch failed', e);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [urlKey]);

  const applyFilters = useCallback(
    (next: SearchFiltersType) => {
      const params = filtersToUrlSearchParams(next);
      const qs = params.toString();
      router.replace(qs ? `/search?${qs}` : '/search', { scroll: false });
    },
    [router],
  );

  const resetAll = useCallback(() => {
    router.replace('/search', { scroll: false });
  }, [router]);

  const loadMore = useCallback(() => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    listingsApi
      .list({ ...filtersToQueryParams(filters), cursor: nextCursor })
      .then((res) => {
        setItems((prev) => [...prev, ...res.items]);
        setNextCursor(res.page.nextCursor);
      })
      .catch((e) => {
         
        console.error('[search] load more failed', e);
      })
      .finally(() => setLoadingMore(false));
  }, [filters, nextCursor, loadingMore]);

  const retry = useCallback(() => {
    setError(false);
    setLoading(true);
    listingsApi
      .list(filtersToQueryParams(filters))
      .then((res) => {
        setItems(res.items);
        setNextCursor(res.page.nextCursor);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [filters]);

  const activeCount = useMemo(() => countActiveFilters(filters), [filters]);
  const defaultRegion = regions.find((r) => r.iso === 'RU-DA');
  const regionLabel = filters.regionId
    ? regions.find((r) => r.id === filters.regionId)?.name
    : defaultRegion?.name ?? null;

  useTrackSearchHistory(
    {
      brandId: filters.brandId,
      modelId: filters.modelId,
      categoryId: filters.categoryId,
      regionId: filters.regionId,
      cityId: filters.cityId,
      bodyType: filters.bodyType,
      fuelType: filters.fuelType,
      transmission: filters.transmission,
      drive: filters.drive,
      priceFrom: filters.priceFrom,
      priceTo: filters.priceTo,
      yearFrom: filters.yearFrom,
      yearTo: filters.yearTo,
    },
    !loading && !error && items.length > 0,
  );

  return (
    <div className="bg-neutral-50">
      <div className="container-content py-4 sm:py-6">
        <nav
          aria-label="breadcrumb"
          className="mb-3 flex items-center gap-1.5 text-sm text-neutral-500"
        >
          <Link href="/" className="hover:text-neutral-900">
            {t('breadcrumb.home')}
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          <span className="text-neutral-900">{t('breadcrumb.search')}</span>
          {regionLabel ? (
            <>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden />
              <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700">
                {regionLabel}
              </span>
            </>
          ) : null}
        </nav>

        <div className="flex flex-col gap-6 lg:flex-row">
          <aside className="hidden w-72 shrink-0 lg:block">
            <div className="sticky top-20 flex flex-col gap-3">
              <KindToggle
                value={filters.kind}
                onChange={(k) => applyFilters({ ...filters, kind: k })}
              />
              {filters.kind === 'PART' || filters.kind === 'WHEEL' ? (
                <PartsSearchFilters
                  filters={filters}
                  brands={brands}
                  onChange={applyFilters}
                />
              ) : (
                <SearchFilters
                  filters={filters}
                  region={region}
                  onRegionChange={setRegion}
                  regions={regions}
                  brands={brands}
                  categories={categories}
                  onChange={applyFilters}
                  onReset={resetAll}
                />
              )}
            </div>
          </aside>

          <main className="min-w-0 flex-1">
            <div className="sticky top-16 z-20 -mx-4 mb-4 flex items-center justify-between gap-3 border-b border-neutral-200 bg-neutral-50/95 px-4 py-3 backdrop-blur lg:static lg:mx-0 lg:mb-5 lg:border-0 lg:bg-transparent lg:p-0">
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  className="gap-2 lg:hidden"
                  onClick={() => setFiltersOpen(true)}
                >
                  <Filter className="h-4 w-4" aria-hidden />
                  {t('mobile.filters')}
                  {activeCount > 0 ? (
                    <span className="rounded-full bg-brand-red-500 px-1.5 py-0.5 text-xs font-semibold text-white">
                      {activeCount}
                    </span>
                  ) : null}
                </Button>
                <h1 className="text-lg font-semibold text-neutral-900 sm:text-xl">
                  {loading
                    ? t('header.loading')
                    : t('header.found', { count: items.length })}
                </h1>
              </div>
              <SearchSortDropdown
                value={filters.sort ?? 'DATE_DESC'}
                onChange={(sort) => applyFilters({ ...filters, sort })}
              />
            </div>

            {activeCount > 0 ? (
              <ActiveFiltersBadges
                filters={filters}
                regions={regions}
                brands={brands}
                categories={categories}
                onChange={applyFilters}
                onReset={resetAll}
              />
            ) : null}

            {error ? (
              <div className="flex flex-col items-center gap-3 rounded-lg border border-neutral-200 bg-white p-10 text-center">
                <p className="text-neutral-700">{t('error.title')}</p>
                <Button type="button" variant="secondary" size="md" onClick={retry}>
                  {t('error.retry')}
                </Button>
              </div>
            ) : loading && items.length === 0 ? (
              <SearchGridSkeleton />
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-neutral-200 bg-white p-10 text-center">
                <SearchX className="h-10 w-10 text-neutral-400" aria-hidden />
                <p className="text-neutral-700">{t('empty.title')}</p>
                <Button type="button" variant="secondary" size="md" onClick={resetAll}>
                  {t('empty.reset')}
                </Button>
              </div>
            ) : (
              <>
                <div className={cn(
                  'grid gap-4',
                  'grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3',
                )}>
                  {items.map((item, idx) => (
                    <HomeListingCard key={item.id} item={item} priority={idx < 4} />
                  ))}
                </div>
                {nextCursor ? (
                  <div className="mt-6 flex justify-center">
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      onClick={loadMore}
                      disabled={loadingMore}
                      className="gap-2"
                    >
                      {loadingMore ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      ) : null}
                      {loadingMore ? t('pagination.loading') : t('pagination.more')}
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </main>
        </div>
      </div>

      {filtersOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-neutral-900/50"
            onClick={() => setFiltersOpen(false)}
            aria-hidden
          />
          <div className="absolute inset-y-0 left-0 flex w-full max-w-sm flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-neutral-200 p-4">
              <span className="text-lg font-semibold text-neutral-900">
                {t('mobile.filters')}
              </span>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="rounded p-1 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                aria-label={t('mobile.close')}
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <div className="mb-3">
                <KindToggle
                  value={filters.kind}
                  onChange={(k) => applyFilters({ ...filters, kind: k })}
                />
              </div>
              {filters.kind === 'PART' || filters.kind === 'WHEEL' ? (
                <PartsSearchFilters
                  filters={filters}
                  brands={brands}
                  onChange={(next) => applyFilters(next)}
                />
              ) : (
                <SearchFilters
                  filters={filters}
                  region={region}
                  onRegionChange={setRegion}
                  regions={regions}
                  brands={brands}
                  categories={categories}
                  onChange={(next) => {
                    applyFilters(next);
                  }}
                  onReset={() => {
                    resetAll();
                    setFiltersOpen(false);
                  }}
                />
              )}
            </div>
            <div className="border-t border-neutral-200 p-4">
              <Button
                type="button"
                variant="primary"
                size="lg"
                className="w-full"
                onClick={() => setFiltersOpen(false)}
              >
                {t('mobile.apply', { count: items.length })}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SearchGridSkeleton() {
  return (
    <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="flex flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white"
        >
          <div className="aspect-[4/3] w-full animate-pulse bg-neutral-200" />
          <div className="flex flex-col gap-3 p-4">
            <div className="h-5 w-1/3 animate-pulse rounded bg-neutral-200" />
            <div className="h-4 w-full animate-pulse rounded bg-neutral-200" />
            <div className="h-4 w-2/3 animate-pulse rounded bg-neutral-200" />
          </div>
        </div>
      ))}
    </div>
  );
}
