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

import { apiFetch } from './client';

interface ItemsResponse<T> {
  items: T[];
}

export const catalogApi = {
  brands: (regionIso?: string) => {
    const params = new URLSearchParams();
    if (regionIso) params.set('regionIso', regionIso);
    const suffix = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<ItemsResponse<BrandDto>>(`/catalog/brands${suffix}`, { method: 'GET' });
  },
  models: (brandId: string) =>
    apiFetch<ItemsResponse<ModelDto>>(`/catalog/brands/${encodeURIComponent(brandId)}/models`, {
      method: 'GET',
    }),
  generations: (modelId: string) =>
    apiFetch<ItemsResponse<GenerationDto>>(
      `/catalog/models/${encodeURIComponent(modelId)}/generations`,
      { method: 'GET' },
    ),
  trims: (modelId: string) =>
    apiFetch<ItemsResponse<TrimDto>>(`/catalog/models/${encodeURIComponent(modelId)}/trims`, {
      method: 'GET',
    }),
  regions: () => apiFetch<ItemsResponse<RegionDto>>('/catalog/regions', { method: 'GET' }),
  cities: (regionId: string) =>
    apiFetch<ItemsResponse<CityDto>>(`/catalog/regions/${encodeURIComponent(regionId)}/cities`, {
      method: 'GET',
    }),
  searchCities: (q: string, regionId?: string, limit = 20) => {
    const params = new URLSearchParams({ q, limit: String(limit) });
    if (regionId) params.set('regionId', regionId);
    return apiFetch<ItemsResponse<CityDto>>(`/catalog/cities/search?${params.toString()}`, {
      method: 'GET',
    });
  },
  nearestCity: (lat: number, lng: number) =>
    apiFetch<{
      city: CityDto;
      regionName: string;
      regionIso: string;
      distanceKm: number;
    }>(`/catalog/cities/nearest?lat=${lat}&lng=${lng}`, { method: 'GET' }),
  categories: () => apiFetch<ItemsResponse<CategoryDto>>('/catalog/categories', { method: 'GET' }),
  // [W3] Клиентский wrapper для SSR-фетча главной; тот же apiFetch используется
  // в Server Component через fetch() + revalidate (см. app/page.tsx).
  popularBrands: (limit = 12) =>
    apiFetch<ItemsResponse<BrandPopularDto>>(`/catalog/brands/popular?limit=${limit}`, {
      method: 'GET',
    }),
  popularCities: (regionIso?: string, limit = 12) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (regionIso) params.set('regionIso', regionIso);
    return apiFetch<ItemsResponse<CityPopularDto>>(`/catalog/cities/popular?${params.toString()}`, {
      method: 'GET',
    });
  },
  // [smart-search] Автокомплит по маркам/моделям/городам. Транслит и
  // разговорные названия обрабатываются на бэкенде («веста» → «Vesta»).
  suggest: (q: string, types?: Array<'BRAND' | 'MODEL' | 'CITY'>) => {
    const params = new URLSearchParams({ q });
    for (const t of types ?? []) params.append('types', t);
    return apiFetch<ItemsResponse<SuggestItemDto>>(`/search/suggest?${params.toString()}`, {
      method: 'GET',
    });
  },
  categoryCounts: () =>
    apiFetch<ItemsResponse<CategoryCountDto>>('/catalog/categories/counts', { method: 'GET' }),
};
