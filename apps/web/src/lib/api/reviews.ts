import type { PromotionType, ReviewDto } from '@avto05/types';

import { publicEnv } from '../env';

import { apiFetch } from './client';

export interface ReviewListPage {
  items: ReviewDto[];
  page: { nextCursor: string | null; limit: number };
}

export interface ReviewListParams {
  cursor?: string;
  limit?: number;
  type?: 'BUYER_TO_SELLER' | 'SELLER_TO_BUYER';
  sort?: 'DATE_DESC' | 'DATE_ASC' | 'RATING_DESC' | 'RATING_ASC';
  rating?: number;
}

export const reviewsApi = {
  replyTo: (reviewId: string, text: string): Promise<ReviewDto> =>
    apiFetch<ReviewDto>(`/reviews/${encodeURIComponent(reviewId)}/reply`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  list: (userId: string, params: ReviewListParams = {}): Promise<ReviewListPage> => {
    const qs = new URLSearchParams();
    if (params.cursor) qs.set('cursor', params.cursor);
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.type) qs.set('type', params.type);
    const path = `/users/${encodeURIComponent(userId)}/reviews${qs.size ? `?${qs}` : ''}`;
    return apiFetch<ReviewListPage>(path);
  },
};

// Server-side helpers с подменой localhost → 127.0.0.1
// (на Windows Node 18+ "localhost" резолвится в ::1, а dev-API биндится только на IPv4).

function getServerApiBase(): string {
  const raw = publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '');
  return raw.replace(/^(https?:\/\/)localhost(?=[:/])/i, '$1127.0.0.1');
}

export interface SellerProfileDto {
  id: string;
  name: string;
  avatarUrl: string | null;
  rating: number;
  reviewsCount: number;
  isDealer: boolean;
  region: string | null;
  city: string | null;
  createdAt: string;
  badges: Array<{
    kind: 'VERIFIED' | 'DEALER' | 'TENURE';
    label: string;
    detail?: string;
    since?: string;
    years?: number;
  }>;
  ratingSummary: {
    average: number;
    count: number;
    distribution: Record<string, number>;
  };
}

export async function fetchSellerProfileServer(
  userId: string,
  revalidate = 30,
): Promise<SellerProfileDto | null> {
  const url = `${getServerApiBase()}/users/${encodeURIComponent(userId)}`;
  const res = await fetch(url, {
    headers: { 'x-client': 'web-ssr' },
    next: { revalidate },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`profile fetch failed: ${res.status}`);
  return (await res.json()) as SellerProfileDto;
}

export async function fetchSellerReviewsServer(
  userId: string,
  params: { limit?: number; cursor?: string; type?: string } = {},
  revalidate = 30,
): Promise<ReviewListPage> {
  const qs = new URLSearchParams();
  qs.set('limit', String(params.limit ?? 20));
  if (params.cursor) qs.set('cursor', params.cursor);
  if (params.type) qs.set('type', params.type);
  const url = `${getServerApiBase()}/users/${encodeURIComponent(userId)}/reviews?${qs}`;
  try {
    const res = await fetch(url, {
      headers: { 'x-client': 'web-ssr' },
      next: { revalidate },
    });
    if (!res.ok) {
      return { items: [], page: { nextCursor: null, limit: params.limit ?? 20 } };
    }
    return (await res.json()) as ReviewListPage;
  } catch {
    return { items: [], page: { nextCursor: null, limit: params.limit ?? 20 } };
  }
}

export interface SellerListingsServerResponse {
  items: Array<{
    id: string;
    shortId: string;
    title: string;
    price: string;
    currency: string;
    year: number;
    mileage: number;
    bodyType: string | null;
    fuelType: string | null;
    transmission: string | null;
    brandName: string | null;
    modelName: string | null;
    cityName: string;
    regionName: string;
    status: string;
    publishedAt: string | null;
    promotions: Array<{ type: PromotionType; until: string }>;
    cover: { id: string; url: string; thumbUrl: string } | null;
  }>;
  page: { nextCursor: string | null; limit: number };
}

export async function fetchSellerListingsServer(
  userId: string,
  limit = 12,
  revalidate = 60,
): Promise<SellerListingsServerResponse> {
  const url = `${getServerApiBase()}/users/${encodeURIComponent(userId)}/listings?limit=${limit}`;
  try {
    const res = await fetch(url, {
      headers: { 'x-client': 'web-ssr' },
      next: { revalidate },
    });
    if (!res.ok) {
      return { items: [], page: { nextCursor: null, limit } };
    }
    return (await res.json()) as SellerListingsServerResponse;
  } catch {
    return { items: [], page: { nextCursor: null, limit } };
  }
}
