import type { DealerType } from '@avto05/types';

import { apiFetch } from './client';

export interface DealerProfilePrivate {
  type: DealerType;
  companyName: string;
  status: 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'REJECTED';
}

export interface DealerListItem {
  userId: string;
  name: string;
  avatarUrl: string | null;
  type: DealerType;
  companyName: string;
  region: string | null;
  city: string | null;
  regionId: string | null;
  listingsCount: number;
  createdAt: string;
}

export interface DealerListResponse {
  items: DealerListItem[];
  page: { nextCursor: string | null; limit: number };
}

export const dealerApi = {
  getMine: () => apiFetch<DealerProfilePrivate>('/me/dealer-profile', { method: 'GET' }),
  patchMine: (body: { type: 'DEALERSHIP' | 'DISMANTLING' | 'PARTS_SHOP' }) =>
    apiFetch<{ type: DealerType }>('/me/dealer-profile', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
};
