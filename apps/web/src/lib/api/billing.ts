import type {
  CreateOrderDto,
  CreateOrderResultDto,
  OrderDto,
  TariffDto,
} from '@avto05/types';

import { apiFetch } from './client';

interface PageOf<T> {
  items: T[];
  page: { nextCursor: string | null; limit: number };
}

export const billingApi = {
  listTariffs: () => apiFetch<{ items: TariffDto[] }>('/billing/tariffs'),
  createOrder: (body: CreateOrderDto) =>
    apiFetch<CreateOrderResultDto>('/billing/orders', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getOrder: (id: string) => apiFetch<OrderDto>(`/billing/orders/${encodeURIComponent(id)}`),
  myOrders: (cursor?: string) =>
    apiFetch<PageOf<OrderDto>>(
      `/me/orders${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
};
