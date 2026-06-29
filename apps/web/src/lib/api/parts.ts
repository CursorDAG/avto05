// [track-W13] Клиент API для запчастей: VIN-подбор + дерево parts/* категорий.
import type { CategoryNodeDto, GenerationDto } from '@avto05/types';

import { apiFetch, ApiError } from './client';

export interface VehicleByVinResponse {
  vin: string;
  brandId: string;
  modelId: string | null;
  generationId: string | null;
  year: number | null;
  source: { brand: string };
}

export interface CategoryTreeResponse {
  items: CategoryNodeDto[];
}

interface ItemsResponse<T> {
  items: T[];
}

export const partsApi = {
  vehicleByVin: async (vin: string, signal?: AbortSignal): Promise<VehicleByVinResponse | null> => {
    try {
      return await apiFetch<VehicleByVinResponse>(
        `/parts/vehicle-by-vin/${encodeURIComponent(vin)}`,
        { method: 'GET', signal },
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }
  },
  categoryTree: () => apiFetch<CategoryTreeResponse>('/categories', { method: 'GET' }),
  generations: (modelId: string) =>
    apiFetch<ItemsResponse<GenerationDto>>(
      `/catalog/models/${encodeURIComponent(modelId)}/generations`,
      { method: 'GET' },
    ),
};

// Хелпер: найти подкорень `parts` в общем дереве категорий и отдать его детей.
export function extractPartsRoot(tree: CategoryNodeDto[]): CategoryNodeDto | null {
  for (const node of tree) {
    if (node.slug === 'parts') return node;
  }
  return null;
}
