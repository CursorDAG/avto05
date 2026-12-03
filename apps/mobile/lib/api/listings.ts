import type { ListingDto, ListingListItem, PaginationMeta } from '@avto05/types';

import { apiFetch } from '../api';

export type ListingListParams = {
  cursor?: string;
  limit?: number;
  q?: string;
  brandId?: string;
  modelId?: string;
  generationId?: string;
  regionId?: string;
  cityId?: string;
  yearFrom?: number;
  yearTo?: number;
  priceFrom?: number;
  priceTo?: number;
  mileageFrom?: number;
  mileageTo?: number;
  transmission?: string[];
  fuelType?: string[];
  drive?: string[];
  bodyType?: string[];
  onlyWithPhoto?: boolean;
  sort?: string;
};

export type ListingListResult = {
  items: ListingListItem[];
  page: PaginationMeta;
};

export type SimilarListingItem = ListingListItem & { score?: number };

export type ListingSimilarResult = {
  items: SimilarListingItem[];
  page: PaginationMeta;
  cached?: boolean;
  generatedAt?: string;
};

// [contract-change 2026-12-03] Телефон объявления необязателен и никогда не
// приходит в DTO. Номер забирается отдельным вызовом; verified=false — продавец
// указал его сам, площадка не подтверждала.
export type ContactRevealResult = {
  phone: string;
  phoneFormatted: string;
  source: 'LISTING_PHONE' | 'VERIFIED_PHONE' | 'DEALER_PROFILE';
  verified: boolean;
  revealedAt: string;
};

function appendValue(usp: URLSearchParams, key: string, value: unknown) {
  if (value === undefined || value === null || value === '') return;
  if (Array.isArray(value)) {
    for (const v of value) {
      if (v !== undefined && v !== null && v !== '') usp.append(key, String(v));
    }
    return;
  }
  if (typeof value === 'boolean') {
    usp.set(key, value ? 'true' : 'false');
    return;
  }
  usp.set(key, String(value));
}

export function buildListingsQuery(params: ListingListParams): string {
  const usp = new URLSearchParams();
  appendValue(usp, 'cursor', params.cursor);
  appendValue(usp, 'limit', params.limit);
  appendValue(usp, 'q', params.q);
  appendValue(usp, 'brandId', params.brandId);
  appendValue(usp, 'modelId', params.modelId);
  appendValue(usp, 'generationId', params.generationId);
  appendValue(usp, 'regionId', params.regionId);
  appendValue(usp, 'cityId', params.cityId);
  appendValue(usp, 'yearFrom', params.yearFrom);
  appendValue(usp, 'yearTo', params.yearTo);
  appendValue(usp, 'priceFrom', params.priceFrom);
  appendValue(usp, 'priceTo', params.priceTo);
  appendValue(usp, 'mileageFrom', params.mileageFrom);
  appendValue(usp, 'mileageTo', params.mileageTo);
  appendValue(usp, 'transmission', params.transmission);
  appendValue(usp, 'fuelType', params.fuelType);
  appendValue(usp, 'drive', params.drive);
  appendValue(usp, 'bodyType', params.bodyType);
  appendValue(usp, 'onlyWithPhoto', params.onlyWithPhoto);
  appendValue(usp, 'sort', params.sort);
  const s = usp.toString();
  return s ? `?${s}` : '';
}

export const listingsApi = {
  list(params: ListingListParams = {}): Promise<ListingListResult> {
    return apiFetch<ListingListResult>('GET', `/listings${buildListingsQuery(params)}`, undefined, {
      auth: false,
    });
  },

  byShortId(shortId: string): Promise<ListingDto> {
    return apiFetch<ListingDto>('GET', `/listings/${encodeURIComponent(shortId)}`, undefined, {
      auth: false,
    });
  },

  similar(id: string, limit = 12): Promise<ListingSimilarResult> {
    return apiFetch<ListingSimilarResult>(
      'GET',
      `/listings/${encodeURIComponent(id)}/similar?limit=${limit}`,
      undefined,
      { auth: false },
    );
  },

  // [contract-change 2026-12-03] Номер не приходит в DTO — забираем его
  // отдельным публичным вызовом перед набором tel:.
  revealContact(idOrShortId: string): Promise<ContactRevealResult> {
    return apiFetch<ContactRevealResult>(
      'POST',
      `/listings/${encodeURIComponent(idOrShortId)}/contact-reveal`,
      undefined,
      { auth: false },
    );
  },
};

export type { ListingListItem };
