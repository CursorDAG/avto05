import type { ListingDto, ListingListItem, PromotionType } from '@avto05/types';
import type { CreateListingRequest, UpdateListingRequest } from '@avto05/validators';
import type { z } from 'zod';

import { publicEnv } from '../env';

import { apiFetch } from './client';

export type CreateListingBody = z.infer<typeof CreateListingRequest>;
export type UpdateListingBody = z.infer<typeof UpdateListingRequest>;

export interface SubmitListingResult {
  id: string;
  status: string;
  requiresPhoneVerification: boolean;
}

export interface ListingListResult {
  items: ListingListItem[];
  page: { nextCursor: string | null; limit: number };
}

/** [smart-search] Ответ каскадного поиска: что распознали и что пришлось ослабить. */
export type SmartMatch =
  | 'EXACT'
  | 'OTHER_YEAR'
  | 'OTHER_MODEL'
  | 'OTHER_CITY'
  | 'OTHER_BRAND'
  | 'TEXT_ONLY'
  | 'NOTHING';

export interface SmartSearchIntent {
  text: string | null;
  year: number | null;
  brand: { id: string; name: string } | null;
  model: { id: string; name: string; brandId: string } | null;
  city: { id: string; name: string } | null;
}

export interface SmartSearchResult {
  intent: SmartSearchIntent;
  match: SmartMatch;
  nearbyCities: Array<{ id: string; name: string; distanceKm: number }>;
  items: ListingListItem[];
}

export interface ListingsQueryParams {
  q?: string;
  categoryId?: string;
  brandId?: string;
  modelId?: string;
  generationId?: string;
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
  regionId?: string;
  cityId?: string;
  bodyType?: string[];
  fuelType?: string[];
  transmission?: string[];
  drive?: string[];
  condition?: string[];
  isNegotiable?: boolean;
  customsCleared?: boolean;
  vehicleAccounting?: string[];
  onlyWithPhoto?: boolean;
  sort?: string;
  cursor?: string;
  limit?: number;
  // [track-W13] Parts filters
  kind?: string;
  partCategorySlug?: string;
  partCondition?: string[];
  partOriginality?: string[];
  partNumber?: string;
  partBrand?: string;
  compatibleBrandId?: string;
  compatibleModelId?: string;
}

function buildQuery(params: ListingsQueryParams | undefined): string {
  if (!params) return '';
  const entries: string[] = [];
  const push = (k: string, v: string): void => {
    entries.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
  };
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item === undefined || item === null || item === '') continue;
        push(key, String(item));
      }
      continue;
    }
    if (typeof value === 'boolean') {
      push(key, value ? 'true' : 'false');
      continue;
    }
    push(key, String(value));
  }
  return entries.length ? `?${entries.join('&')}` : '';
}

export interface ListingsFetchInit {
  signal?: AbortSignal;
}

export const listingsApi = {
  // Каскадный поиск: разбирает «махачкала приора 2012» на город/модель/год и
  // ослабляет запрос ступенями, пока не найдётся хоть что-то.
  smart: (q: string, limit = 24, init?: ListingsFetchInit) =>
    apiFetch<SmartSearchResult>(`/listings/smart?q=${encodeURIComponent(q)}&limit=${limit}`, {
      method: 'GET',
      signal: init?.signal,
    }),
  list: (params?: ListingsQueryParams, init?: ListingsFetchInit) =>
    apiFetch<ListingListResult>(`/listings${buildQuery(params)}`, {
      method: 'GET',
      signal: init?.signal,
    }),
  get: (idOrShortId: string, init?: ListingsFetchInit) =>
    apiFetch<ListingDto>(`/listings/${encodeURIComponent(idOrShortId)}`, {
      method: 'GET',
      signal: init?.signal,
    }),
  create: (body: CreateListingBody) =>
    apiFetch<ListingDto>('/listings', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  update: (idOrShortId: string, body: UpdateListingBody) =>
    apiFetch<ListingDto>(`/listings/${encodeURIComponent(idOrShortId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  uploadPhoto: (idOrShortId: string, file: File) => {
    const form = new FormData();
    form.append('image', file, file.name);
    return apiFetch<{ id: string }>(`/listings/${encodeURIComponent(idOrShortId)}/photos/upload`, {
      method: 'POST',
      body: form,
    });
  },
  deletePhoto: (idOrShortId: string, photoId: string) =>
    apiFetch<{ ok: true }>(
      `/listings/${encodeURIComponent(idOrShortId)}/photos/${encodeURIComponent(photoId)}`,
      { method: 'DELETE' },
    ),
  revealContact: (idOrShortId: string, init?: ListingsFetchInit) =>
    apiFetch<ContactRevealResult>(`/listings/${encodeURIComponent(idOrShortId)}/contact-reveal`, {
      method: 'POST',
      signal: init?.signal,
    }),

  // ---- «Мои объявления» (/me/listings) ----
  mine: (params?: { cursor?: string; limit?: number }, init?: ListingsFetchInit) =>
    apiFetch<ListingListResult>(`/me/listings${buildQuery(params)}`, {
      method: 'GET',
      signal: init?.signal,
    }),
  applyCredit: (id: string, type: 'TOP' | 'URGENT') =>
    apiFetch<ListingDto>(`/listings/${encodeURIComponent(id)}/apply-credit`, {
      method: 'POST',
      body: JSON.stringify({ type }),
    }),
  submit: (id: string) =>
    apiFetch<SubmitListingResult>(`/listings/${encodeURIComponent(id)}/submit`, {
      method: 'POST',
    }),
  archive: (id: string) =>
    apiFetch<{ ok: true }>(`/listings/${encodeURIComponent(id)}/archive`, { method: 'POST' }),
  markSold: (id: string) =>
    apiFetch<{ ok: true }>(`/listings/${encodeURIComponent(id)}/sold`, { method: 'POST' }),
  remove: (id: string) =>
    apiFetch<{ ok: true }>(`/listings/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export interface ContactRevealResult {
  phone: string;
  phoneFormatted: string;
  source: 'LISTING_PHONE' | 'VERIFIED_PHONE' | 'DEALER_PROFILE';
  // [contract-change 2026-12-03] false — продавец указал номер сам, площадка
  // его не проверяла: на карточке показываем предупреждение.
  verified: boolean;
  revealedAt: string;
}

// ---- Server-side helpers (SSR-fetch без кук, для публичных PUBLISHED) ----
// На Windows Node 18+ fetch резолвит "localhost" в ::1, но dev-API биндится только
// на IPv4 → ECONNREFUSED. Подменяем localhost → 127.0.0.1 только для server fetch.

function getServerApiBase(): string {
  const raw = publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '');
  return raw.replace(/^(https?:\/\/)localhost(?=[:/])/i, '$1127.0.0.1');
}

export interface ServerFetchResult<T> {
  status: number;
  data: T | null;
}

export async function fetchListingByShortIdServer(
  shortId: string,
  options: { revalidate?: number; cookieHeader?: string } = {},
): Promise<ServerFetchResult<ListingDto>> {
  const url = `${getServerApiBase()}/listings/${encodeURIComponent(shortId)}`;
  const headers: Record<string, string> = { 'x-client': 'web-ssr' };
  if (options.cookieHeader) headers.cookie = options.cookieHeader;
  const res = await fetch(url, {
    headers,
    next: { revalidate: options.revalidate ?? 30 },
  });
  if (res.status === 404 || res.status === 401 || res.status === 403) {
    return { status: res.status, data: null };
  }
  if (!res.ok) {
    throw new Error(`listing fetch failed: ${res.status}`);
  }
  const json = (await res.json()) as ListingDto;
  return { status: res.status, data: json };
}

export interface ListingSimilarServerItem {
  id: string;
  shortId: string;
  title: string;
  price: string;
  currency: string;
  year: number;
  mileage: number;
  bodyType: string;
  fuelType: string;
  transmission: string;
  brandName: string;
  modelName: string;
  cityName: string;
  regionName: string;
  status: string;
  publishedAt: string | null;
  promotions: Array<{ type: PromotionType; until: string }>;
  cover: { id: string; url: string; thumbUrl: string } | null;
  score?: number;
}

export interface ListingSimilarServerResponse {
  items: ListingSimilarServerItem[];
  page: { nextCursor: string | null; limit: number };
  cached?: boolean;
  generatedAt?: string;
}

export async function fetchSimilarListingsServer(
  listingId: string,
  limit = 12,
): Promise<ListingSimilarServerResponse> {
  const url = `${getServerApiBase()}/listings/${encodeURIComponent(listingId)}/similar?limit=${limit}`;
  try {
    const res = await fetch(url, {
      headers: { 'x-client': 'web-ssr' },
      next: { revalidate: 60 },
    });
    if (!res.ok) {
      return { items: [], page: { nextCursor: null, limit } };
    }
    return (await res.json()) as ListingSimilarServerResponse;
  } catch {
    return { items: [], page: { nextCursor: null, limit } };
  }
}
