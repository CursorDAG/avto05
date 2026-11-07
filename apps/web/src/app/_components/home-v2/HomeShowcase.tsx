'use client';

import type { ListingListItem } from '@avto05/types';
import { useEffect, useState } from 'react';

import { ShowcaseCard } from './ShowcaseCard';

import { CITY_CHANGED_EVENT, readCityCookie } from '@/lib/city';
import { publicEnv } from '@/lib/env';
import {
  buildPersonalizedQuery,
  dedupById,
  deterministicShuffle,
} from '@/lib/personalization/buildPersonalizedQuery';
import { readSearchHistoryFromCookie } from '@/lib/personalization/searchHistory';

const LIMIT = 12;

/**
 * Витрина главной: сервер отдаёт свежие объявления из ISR-кэша, а выбранный
 * город и персонализация догружаются в браузере — так главная остаётся
 * статической и не читает cookies на сервере.
 *
 * Город из шапки — жёсткий фильтр: если в нём есть объявления, лента состоит
 * только из них. Подмешивать другие города нельзя — иначе переключение города
 * выглядит нерабочим. Если в городе пусто, fallback — регион.
 */
export function HomeShowcase({ initialItems }: { initialItems: ListingListItem[] }) {
  const [items, setItems] = useState(initialItems);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const onCityChanged = (): void => setRefreshKey((key) => key + 1);
    window.addEventListener(CITY_CHANGED_EVENT, onCityChanged);
    return () => window.removeEventListener(CITY_CHANGED_EVENT, onCityChanged);
  }, []);

  useEffect(() => {
    const city = readCityCookie();
    const controller = new AbortController();
    const apiBase = publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '');

    const fetchItems = async (params: URLSearchParams): Promise<ListingListItem[]> => {
      try {
        const res = await fetch(`${apiBase}/listings?${params.toString()}`, {
          signal: controller.signal,
          headers: { accept: 'application/json' },
        });
        if (!res.ok) return [];
        const json = (await res.json()) as { items?: ListingListItem[] };
        return dedupById(json.items ?? []);
      } catch {
        return [];
      }
    };

    // Пустой ответ не должен стирать уже отрисованную ленту: лучше оставить
    // SSR-объявления, чем показать пустую витрину.
    const commit = (next: ListingListItem[]): void => {
      if (!controller.signal.aborted && next.length > 0) setItems(next);
    };

    const listParams = (extra: Record<string, string>): URLSearchParams =>
      new URLSearchParams({ sort: 'DATE_DESC', limit: String(LIMIT), ...extra });

    const load = async (): Promise<void> => {
      if (city.id) {
        const cityItems = await fetchItems(listParams({ cityId: city.id }));
        if (cityItems.length > 0) {
          commit(cityItems);
          return;
        }
        // В городе пока нет объявлений — показываем регион, чтобы лента не была пустой.
        if (city.regionId) {
          const regionItems = await fetchItems(listParams({ regionId: city.regionId }));
          if (regionItems.length > 0) {
            commit(regionItems);
            return;
          }
        }
        return;
      }

      const history = readSearchHistoryFromCookie(
        typeof document === 'undefined' ? null : document.cookie || null,
      );
      const personalized = buildPersonalizedQuery(history);
      const hasPersonalization =
        history.length > 0 && (Boolean(personalized.brandId) || Boolean(personalized.categoryId));

      const personalParams = listParams({});
      if (personalized.brandId) personalParams.set('brandId', personalized.brandId);
      if (personalized.categoryId) personalParams.set('categoryId', personalized.categoryId);
      if (personalized.priceFrom !== undefined) {
        personalParams.set('priceFrom', String(personalized.priceFrom));
      }
      if (personalized.priceTo !== undefined) {
        personalParams.set('priceTo', String(personalized.priceTo));
      }

      // Регион без конкретного города (старый cookie / ручной выбор «Махачкала»):
      // и лента, и персонализация остаются внутри региона — чужие города не
      // подмешиваются.
      if (city.regionId) {
        personalParams.set('regionId', city.regionId);
        const [regionItems, personalItems] = await Promise.all([
          fetchItems(listParams({ regionId: city.regionId })),
          hasPersonalization
            ? fetchItems(personalParams)
            : Promise.resolve([] as ListingListItem[]),
        ]);
        const seed = personalItems[0]?.id ?? regionItems[0]?.id ?? 'region-seed';
        commit(
          dedupById([...deterministicShuffle(personalItems, seed), ...regionItems]).slice(0, LIMIT),
        );
        return;
      }

      // DEFAULT_CITY не содержит id: у дефолтного посетителя фильтра города нет,
      // остаётся прежнее региональное поведение с персонализацией по истории.
      if (!hasPersonalization) return;

      const matched = await fetchItems(personalParams);
      if (matched.length === 0) return;
      const seed = matched[0]?.id ?? 'default-seed';
      commit(dedupById([...deterministicShuffle(matched, seed), ...initialItems]).slice(0, LIMIT));
    };

    void load();

    return () => controller.abort();
  }, [initialItems, refreshKey]);

  return (
    <div
      data-testid="home-showcase"
      className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4"
    >
      {items.map((item, index) => (
        <ShowcaseCard key={item.id} item={item} index={index} priority={index < 2} />
      ))}
    </div>
  );
}
