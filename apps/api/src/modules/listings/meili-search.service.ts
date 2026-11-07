// [track-V4] Read-only wrapper над Meilisearch HTTP API для публичного
// /listings. Индексацией занимается воркер (track-D); API только читает.
// Используем fetch напрямую, а не SDK — чтобы не добавлять зависимость
// в apps/api (см. запрет в CLAUDE.md).
//
// Конфигурация через MEILI_HOST / MEILI_MASTER_KEY. Если не заданы,
// enabled=false и вызывающий код должен уйти на Prisma fallback.

import { toSearchQuery } from '@avto05/validators';
import { Injectable } from '@nestjs/common';

export const LISTINGS_INDEX = 'listings';
const MEILI_SEARCH_TIMEOUT_MS = 1500;

export interface MeiliSearchParams {
  q?: string;
  filter?: string[];
  sort?: string[];
  limit: number;
  offset: number;
}

export interface MeiliSearchResult {
  ids: string[];
  totalHits: number;
}

@Injectable()
export class MeiliSearchService {
  private readonly host: string | null;
  private readonly apiKey: string | null;

  constructor() {
    const host = process.env.MEILI_HOST?.trim();
    const apiKey = process.env.MEILI_MASTER_KEY?.trim();
    this.host = host && apiKey ? host.replace(/\/$/, '') : null;
    this.apiKey = host && apiKey ? apiKey : null;
  }

  get enabled(): boolean {
    return this.host !== null;
  }

  async searchIds(params: MeiliSearchParams): Promise<MeiliSearchResult> {
    if (!this.host || !this.apiKey) {
      throw new Error('Meilisearch is not configured');
    }
    const body: Record<string, unknown> = {
      // [smart-search] Запрос приводим к той же латинской форме, что и
      // индексируемое поле searchText: «веста» → «vesta» → находит «LADA Vesta».
      q: params.q ? toSearchQuery(params.q) : '',
      limit: params.limit,
      offset: params.offset,
      attributesToRetrieve: ['id'],
    };
    if (params.filter && params.filter.length > 0) body.filter = params.filter;
    if (params.sort && params.sort.length > 0) body.sort = params.sort;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), MEILI_SEARCH_TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetch(
        `${this.host}/indexes/${encodeURIComponent(LISTINGS_INDEX)}/search`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.apiKey}`,
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        },
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(
        `Meilisearch search failed: ${response.status} ${response.statusText} ${text}`,
      );
    }

    const data = (await response.json()) as {
      hits?: Array<{ id?: string }>;
      estimatedTotalHits?: number;
      totalHits?: number;
    };
    const hits = data.hits ?? [];
    const ids = hits
      .map((h) => h.id)
      .filter((v): v is string => typeof v === 'string');
    const totalHits =
      typeof data.estimatedTotalHits === 'number'
        ? data.estimatedTotalHits
        : typeof data.totalHits === 'number'
          ? data.totalHits
          : ids.length;
    return { ids, totalHits };
  }
}
