// [track-D-phase3] One-shot migration script: создаёт/обновляет индекс
// `listings` и его настройки (searchable / filterable / sortable / ranking).
//
// Запуск: pnpm --filter @avto05/worker exec tsx scripts/setup-meili-index.ts
//
// Скрипт идемпотентен: на существующем индексе обновляет settings, не падает.
// Здесь tsx — допустимое исключение из правила «node --import @swc-node/...
// register» (см. AGENT_GUIDE §17a): standalone-script без декораторов / NestJS
// DI, поэтому проблема esbuild + emitDecoratorMetadata не актуальна.

import {
  createMeiliClient,
  meiliConfigFromEnv,
  LISTINGS_INDEX,
} from '../src/search/meili-client.js';
import {
  LISTING_INDEX_PRIMARY_KEY,
  LISTING_INDEX_SETTINGS,
} from '../src/search/listing-index.js';

const TASK_TIMEOUT_MS = 60_000;

async function main(): Promise<void> {
  const cfg = meiliConfigFromEnv();
  const client = createMeiliClient(cfg);

  const existing = await client.raw.getIndexes({ limit: 1000 });
  const has = existing.results.some((idx) => idx.uid === LISTINGS_INDEX);

  if (!has) {
    const create = await client.raw.createIndex(LISTINGS_INDEX, {
      primaryKey: LISTING_INDEX_PRIMARY_KEY,
    });
    await client.raw.waitForTask(create.taskUid, { timeOutMs: TASK_TIMEOUT_MS });
    console.log(`[setup-meili-index] index "${LISTINGS_INDEX}" created`);
  } else {
    console.log(`[setup-meili-index] index "${LISTINGS_INDEX}" already exists, updating settings`);
  }

  const index = client.listings();

  const settings = await index.updateSettings({
    searchableAttributes: [...LISTING_INDEX_SETTINGS.searchableAttributes],
    filterableAttributes: [...LISTING_INDEX_SETTINGS.filterableAttributes],
    sortableAttributes: [...LISTING_INDEX_SETTINGS.sortableAttributes],
    rankingRules: [...LISTING_INDEX_SETTINGS.rankingRules],
  });
  await client.raw.waitForTask(settings.taskUid, { timeOutMs: TASK_TIMEOUT_MS });
  console.log('[setup-meili-index] settings updated');
}

main().catch((err) => {
  console.error('[setup-meili-index] failed:', err);
  process.exit(1);
});

