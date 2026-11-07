'use client';

import type { BrandDto, CategoryDto, ListingListItem, RegionDto } from '@avto05/types';
import { Button, cn } from '@avto05/ui';
import { ChevronRight, Filter, Loader2, SearchX, X } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  countActiveFilters,
  filtersToQueryParams,
  filtersToUrlSearchParams,
  parseSearchFilters,
  type SearchFilters as SearchFiltersType,
} from '../_lib/filters';
import { shouldUseSmartSearch } from '../_lib/searchMode';

import { ActiveFiltersBadges } from './ActiveFiltersBadges';
import { PartsSearchFilters, KindToggle } from './PartsSearchFilters';
import { SearchFilters } from './SearchFilters';
import { SearchSortDropdown } from './SearchSortDropdown';

import { ShowcaseCard } from '@/app/_components/home-v2/ShowcaseCard';
import { SearchSuggest } from '@/components/search/SearchSuggest';
import { catalogApi } from '@/lib/api/catalog';
import {
  listingsApi,
  type ListingListResult,
  type SmartMatch,
  type SmartSearchIntent,
} from '@/lib/api/listings';
import { useTrackSearchHistory } from '@/lib/personalization/useTrackSearchHistory';

function smartBannerText(
  smart: { match: SmartMatch; intent: SmartSearchIntent } | null,
  t: (key: string, values?: Record<string, string | number>) => string,
): string | null {
  if (!smart || smart.match === 'EXACT') return null;
  const { intent, match } = smart;
  const model = intent.model?.name ?? '';
  const brand = intent.brand?.name ?? '';
  switch (match) {
    case 'OTHER_YEAR':
      return t('smart.otherYear', { model, year: intent.year ?? '' });
    case 'OTHER_MODEL':
      return t('smart.otherModel', { model, brand });
    case 'OTHER_BRAND':
      return t('smart.otherBrand', { model, brand });
    case 'OTHER_CITY':
      return t('smart.otherCity', { city: intent.city?.name ?? '', cities: '' });
    case 'TEXT_ONLY':
      return t('smart.textOnly');
    default:
      return null;
  }
}

interface SearchPageClientProps {
  initialFilters: SearchFiltersType;
  initialListings: ListingListItem[];
  initialNextCursor: string | null;
  initialError: boolean;
  initialSmart?: { match: SmartMatch; intent: SmartSearchIntent } | null;
  regions: RegionDto[];
  brands: BrandDto[];
  categories: CategoryDto[];
}

export function SearchPageClient({
  initialFilters,
  initialListings,
  initialNextCursor,
  initialError,
  initialSmart = null,
  regions,
  brands,
  categories,
}: SearchPageClientProps) {
  const t = useTranslations('search');
  const urlParams = useSearchParams();

  const [filters, setFilters] = useState<SearchFiltersType>(initialFilters);
  const [items, setItems] = useState<ListingListItem[]>(initialListings);
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(initialError);
  const [smart, setSmart] = useState<{ match: SmartMatch; intent: SmartSearchIntent } | null>(
    initialSmart,
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [region, setRegion] = useState<string | undefined>(initialFilters.regionId);
  // [smart-search] Если по запросу ничего нет — предлагаем похожие объявления
  // той же марки вместо «сбросить всё и показать что попало».
  const [alternatives, setAlternatives] = useState<ListingListItem[]>([]);
  const [alternativesBrand, setAlternativesBrand] = useState<string | null>(null);
  // Что именно искал пользователь, если запрос опознан как модель/марка.
  const [resolvedModel, setResolvedModel] = useState<string | null>(null);

  const [alternativesLoading, setAlternativesLoading] = useState(false);

  const hydratedRef = useRef(false);
  const urlKey = urlParams?.toString() ?? '';
  // Фильтры меняем без RSC-навигации: history.replaceState + клиентский fetch.
  // Это убирает второй (серверный) запрос на каждую сортировку.
  const [queryKey, setQueryKey] = useState(urlKey);

  useEffect(() => {
    // [W4] Skip первого рендера: SSR уже отдал initialListings с теми же фильтрами.
    if (!hydratedRef.current) {
      hydratedRef.current = true;
      return;
    }
    const parsed = parseSearchFilters(new URLSearchParams(queryKey));
    setFilters(parsed);
    const ctrl = new AbortController();
    setLoading(true);
    setError(false);
    // Те же правила, что и на сервере: каскадный smart не держит явные фильтры.
    const smartQuery = shouldUseSmartSearch(parsed) ? parsed.q : undefined;
    const request = smartQuery
      ? listingsApi.smart(smartQuery, parsed.limit ?? 24, { signal: ctrl.signal }).then((res) => {
          setSmart({ match: res.match, intent: res.intent });
          return { items: res.items, page: { nextCursor: null, limit: res.items.length } };
        })
      : listingsApi
          .list(filtersToQueryParams(parsed), { signal: ctrl.signal })
          .then((res: ListingListResult) => {
            setSmart(null);
            return res;
          });

    request
      .then((res) => {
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
  }, [queryKey]);

  // Роутер обновил URL (переход по ссылке/подсказке, back/forward) — подхватываем.
  useEffect(() => {
    const live = window.location.search.replace(/^\?/, '');
    // replaceState уже опередил состояние роутера: локальный ключ верный.
    if (live !== urlKey) return;
    if (urlKey !== queryKey) setQueryKey(urlKey);
  }, [urlKey, queryKey]);

  const updateQuery = useCallback((qs: string) => {
    window.history.replaceState(null, '', qs ? `/search?${qs}` : '/search');
    setQueryKey(qs);
  }, []);

  const applyFilters = useCallback(
    (next: SearchFiltersType) => {
      // Контролы должны реагировать сразу: url и серверный рендер приходят
      // на ~150 мс позже, и без оптимистичного состояния select успевает
      // визуально откатиться к прежнему значению.
      setFilters(next);
      const params = filtersToUrlSearchParams(next);
      updateQuery(params.toString());
    },
    [updateQuery],
  );

  const resetAll = useCallback(() => {
    setFilters(parseSearchFilters(new URLSearchParams()));
    updateQuery('');
  }, [updateQuery]);

  // Сброс фильтров сохраняет поисковый запрос: иначе пользователь вместо
  // «приора» внезапно видит все объявления подряд.
  const resetFiltersOnly = useCallback(() => {
    const params = new URLSearchParams();
    if (filters.q) params.set('q', filters.q);
    setFilters(parseSearchFilters(params));
    updateQuery(params.toString());
  }, [filters.q, updateQuery]);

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

  useEffect(() => {
    const query = filters.q?.trim();
    const yearFrom = filters.yearFrom;
    const yearTo = filters.yearTo;

    if (loading || items.length > 0) {
      setAlternatives([]);
      setAlternativesBrand(null);
      setResolvedModel(null);
      return;
    }

    // Запрос целиком состоял из года: марку/модель не определить, поэтому
    // предлагаем свежие объявления, а не пустую страницу.
    if (!query) {
      setResolvedModel(null);
      if (yearFrom === undefined && yearTo === undefined) {
        setAlternatives([]);
        setAlternativesBrand(null);
        return;
      }
      const ctrl = new AbortController();
      setAlternativesLoading(true);
      listingsApi
        .list({ limit: 4, sort: 'DATE_DESC' })
        .then((res) => {
          if (!ctrl.signal.aborted) setAlternatives(res.items);
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setAlternatives([]);
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setAlternativesLoading(false);
        });
      return () => ctrl.abort();
    }

    const ctrl = new AbortController();
    setAlternativesLoading(true);

    // Запрос не дал объявлений: смотрим, что он вообще означает, и предлагаем
    // объявления найденной марки. «приора» → LADA (ВАЗ) Priora → другие LADA.
    catalogApi
      .suggest(query)
      .then(async (res) => {
        if (ctrl.signal.aborted) return;
        const top = res.items[0];
        if (!top) {
          setAlternatives([]);
          return;
        }
        if (top.type === 'MODEL') setResolvedModel(top.label);
        const brandName = top.type === 'BRAND' ? top.label : top.secondaryLabel;
        const brand = brandName ? brands.find((b) => b.name === brandName) : undefined;
        if (!brand) {
          setAlternatives([]);
          return;
        }
        const listed = await listingsApi.list({ brandId: brand.id, limit: 4 });
        if (ctrl.signal.aborted) return;
        setAlternatives(listed.items);
        setAlternativesBrand(brand.name);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setAlternatives([]);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setAlternativesLoading(false);
      });

    return () => ctrl.abort();
  }, [brands, filters.q, filters.yearFrom, filters.yearTo, items.length, loading]);

  const activeCount = useMemo(() => countActiveFilters(filters), [filters]);
  // В URL хранится только cityId, а CityCombobox восстанавливает подпись лишь по
  // названию. В выдаче с фильтром по городу все объявления — из него, поэтому
  // имя берём из первой карточки: фильтр не выглядит пустым после перезагрузки.
  const selectedCityLabel = useMemo(
    () => (filters.cityId ? (items[0]?.cityName ?? undefined) : undefined),
    [filters.cityId, items],
  );
  // Пустая выдача из-за фильтра по году (запрос целиком был годом).
  // Вычисляем, а не храним в state: иначе SSR показывает общий текст,
  // и сообщение «за 2012 год объявлений нет» появляется только после гидрации.
  const yearOnly =
    !filters.q &&
    (filters.yearFrom !== undefined || filters.yearTo !== undefined) &&
    items.length === 0;
  const defaultRegion = regions.find((r) => r.iso === 'RU-DA');
  const regionLabel = filters.regionId
    ? regions.find((r) => r.id === filters.regionId)?.name
    : (defaultRegion?.name ?? null);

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
          <ChevronRight className="h-4 w-4" aria-hidden />
          <span className="text-neutral-900">{t('breadcrumb.search')}</span>
          {regionLabel ? (
            <>
              <ChevronRight className="h-4 w-4" aria-hidden />
              <span className="rounded-sm bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700">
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
                <PartsSearchFilters filters={filters} brands={brands} onChange={applyFilters} />
              ) : (
                <SearchFilters
                  filters={filters}
                  region={region}
                  onRegionChange={setRegion}
                  regions={regions}
                  brands={brands}
                  categories={categories}
                  cityLabel={selectedCityLabel}
                  onChange={applyFilters}
                  onReset={resetAll}
                />
              )}
            </div>
          </aside>

          <div className="min-w-0 flex-1">
            <div className="mb-3">
              <SearchSuggest
                band
                withButton
                initialQuery={filters.q ?? ''}
                placeholder={t('smartPlaceholder')}
                onSearch={(text) => applyFilters({ ...filters, q: text || undefined })}
                preserveQuery={queryKey}
              />
            </div>
            <div className="sticky top-16 z-20 -mx-4 mb-4 flex flex-wrap items-center gap-3 border-b border-neutral-200 bg-neutral-50/95 px-4 py-3 backdrop-blur lg:static lg:mx-0 lg:mb-5 lg:border-0 lg:bg-transparent lg:p-0">
              <Button
                type="button"
                variant="secondary"
                size="md"
                className="order-1 shrink-0 gap-2 lg:hidden"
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
              <div className="order-2 ml-auto shrink-0 lg:order-2">
                <SearchSortDropdown
                  value={filters.sort ?? 'DATE_DESC'}
                  onChange={(sort) => applyFilters({ ...filters, sort })}
                />
              </div>
              <h1 className="order-3 w-full text-sm font-medium text-neutral-500 lg:order-1 lg:w-auto lg:text-xl lg:font-semibold lg:text-neutral-900">
                {loading ? t('header.loading') : t('header.found', { count: items.length })}
              </h1>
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
              <div className="flex flex-col gap-6">
                <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-neutral-200 bg-white p-10 text-center">
                  <SearchX className="h-10 w-10 text-neutral-400" aria-hidden />
                  <p className="text-base font-semibold text-neutral-900">
                    {resolvedModel
                      ? t('empty.titleForModel', { model: resolvedModel })
                      : yearOnly &&
                          filters.yearFrom === filters.yearTo &&
                          filters.yearFrom !== undefined
                        ? t('empty.titleForYear', { year: filters.yearFrom })
                        : yearOnly && filters.yearFrom !== undefined && filters.yearTo !== undefined
                          ? t('empty.titleForYearRange', {
                              from: filters.yearFrom,
                              to: filters.yearTo,
                            })
                          : filters.q
                            ? t('empty.titleFor', { query: filters.q })
                            : t('empty.title')}
                  </p>
                  {resolvedModel ? (
                    <p className="max-w-md text-sm text-neutral-500">{t('empty.hintModel')}</p>
                  ) : yearOnly ? (
                    <p className="max-w-md text-sm text-neutral-500">{t('empty.hintYear')}</p>
                  ) : filters.q ? (
                    <p className="max-w-md text-sm text-neutral-500">{t('empty.hint')}</p>
                  ) : null}
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button type="button" variant="secondary" size="md" onClick={resetFiltersOnly}>
                      {t('empty.reset')}
                    </Button>
                    <Link
                      href="/search"
                      className="text-sm font-medium text-brand-red-700 underline-offset-2 hover:underline"
                    >
                      {t('empty.showAll')}
                    </Link>
                  </div>
                </div>

                {alternativesLoading ? (
                  <p className="text-center text-sm text-neutral-500">
                    {t('empty.alternativesLoading')}
                  </p>
                ) : alternatives.length > 0 ? (
                  <section className="flex flex-col gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4 sm:p-5">
                    <div className="flex flex-col gap-0.5">
                      <h2 className="text-lg font-bold text-neutral-900">
                        {t('empty.alternativesTitle')}
                      </h2>
                      {alternativesBrand ? (
                        <p className="text-sm text-neutral-500">
                          {t('empty.alternativesSubtitle', { brand: alternativesBrand })}
                        </p>
                      ) : yearOnly ? (
                        <p className="text-sm text-neutral-500">
                          {t('empty.alternativesSubtitleFresh')}
                        </p>
                      ) : null}
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-2 xl:grid-cols-3">
                      {alternatives.map((item) => (
                        <ShowcaseCard key={item.id} item={item} />
                      ))}
                    </div>
                  </section>
                ) : null}
              </div>
            ) : (
              <>
                {smartBannerText(smart, t) ? (
                  <div
                    role="status"
                    className="mb-3 rounded-lg border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-900"
                  >
                    {smartBannerText(smart, t)}
                  </div>
                ) : null}
                <div
                  data-testid="search-results"
                  className={cn(
                    'grid gap-2.5 sm:gap-4',
                    'grid-cols-2 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3',
                  )}
                >
                  {items.map((item, idx) => (
                    <ShowcaseCard key={item.id} item={item} priority={idx < 4} />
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
          </div>
        </div>
      </div>

      {filtersOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-neutral-900/50"
            onClick={() => setFiltersOpen(false)}
            aria-hidden
          />
          <div
            className="absolute inset-x-0 bottom-0 flex flex-col rounded-t-xl bg-white shadow-lg"
            style={{ maxHeight: '85vh' }}
          >
            <span
              aria-hidden
              className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-neutral-200"
            />
            <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
              <span className="text-lg font-semibold text-neutral-900">{t('mobile.filters')}</span>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="rounded-full p-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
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
                  cityLabel={selectedCityLabel}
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
            <div className="border-t border-neutral-100 p-4">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full border-theme-blue-700 bg-theme-blue-700 text-white hover:bg-theme-blue-800"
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
    <div className="grid gap-2.5 sm:gap-4 grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="flex flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white"
        >
          <div className="aspect-[4/3] w-full animate-pulse bg-neutral-200" />
          <div className="flex flex-col gap-3 p-4">
            <div className="h-5 w-1/3 animate-pulse rounded-sm bg-neutral-200" />
            <div className="h-4 w-full animate-pulse rounded-sm bg-neutral-200" />
            <div className="h-4 w-2/3 animate-pulse rounded-sm bg-neutral-200" />
          </div>
        </div>
      ))}
    </div>
  );
}
