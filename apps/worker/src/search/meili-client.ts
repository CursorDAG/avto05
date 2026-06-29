// [track-D-phase3] DI-friendly обёртка над MeilisearchClient. Используется
// search-reindex.processor.ts (рантайм) и scripts/setup-meili-index.ts
// (одноразовая миграция). Конфигурация — через MEILI_HOST + MEILI_MASTER_KEY
// из process.env (заводятся в .env.example с Phase 1, см. /docs/ARCHITECTURE.md).

import { MeiliSearch, type Index } from 'meilisearch';

export const LISTINGS_INDEX = 'listings';

export interface MeiliConfig {
  host: string;
  apiKey: string;
}

export interface MeiliClient {
  raw: MeiliSearch;
  listings(): Index;
}

export function meiliConfigFromEnv(env: NodeJS.ProcessEnv = process.env): MeiliConfig {
  const host = env.MEILI_HOST?.trim();
  const apiKey = env.MEILI_MASTER_KEY?.trim();
  if (!host) {
    throw new Error('MEILI_HOST не задан в окружении (см. .env.example)');
  }
  if (!apiKey) {
    throw new Error('MEILI_MASTER_KEY не задан в окружении (см. .env.example)');
  }
  return { host, apiKey };
}

export function createMeiliClient(cfg: MeiliConfig): MeiliClient {
  const raw = new MeiliSearch({ host: cfg.host, apiKey: cfg.apiKey });
  return {
    raw,
    listings() {
      return raw.index(LISTINGS_INDEX);
    },
  };
}
