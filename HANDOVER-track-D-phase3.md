# HANDOVER — Track D / Phase 3 (Meilisearch real indexing)

Дата: 2026-05-01.

## Что закрыто

pending из `HANDOVER-phase-2.5.md` → секция «Meilisearch — реальная
индексация». Процессор `apps/worker/src/processors/search-reindex.processor.ts`
больше не stub — пишет документы в реальный индекс Meilisearch `listings`
через `MeiliClient.index('listings').updateDocuments([doc])`.

## Что добавлено

| Файл/место                                                  | Назначение                                                                     |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `apps/worker/package.json`                                  | Добавлена зависимость `meilisearch@^0.46.0` (совместима с сервером v1.10).     |
| `apps/worker/src/search/meili-client.ts`                    | DI-friendly обёртка: `createMeiliClient`, `meiliConfigFromEnv`.                |
| `apps/worker/src/search/listing-index.ts`                   | Константы индекса + `computePromotionRank`.                                    |
| `apps/worker/src/search/listing-document.ts`                | `buildListingDocument` — маппер Listing → Meili doc.                           |
| `apps/worker/scripts/setup-meili-index.ts`                  | One-shot idempotent миграция индекса (`pnpm --filter @avto05/worker setup:meili`). |
| `apps/worker/scripts/smoke-reindex.ts`                      | Runtime smoke: создаёт листинг + job + ждёт документа в Meili.                 |
| `apps/worker/src/processors/search-reindex.processor.ts`    | Заменён log.info на реальный `updateDocuments([buildListingDocument(…)])`.     |
| `apps/worker/src/main.ts`                                   | Инъекция `MeiliClient` в `createSearchReindexRuntime`.                         |
| `apps/worker/vitest.integration.config.ts`                  | Новая конфигурация для integration-тестов.                                     |
| `apps/worker/test/integration/lib/setup-env.ts`             | Дефолты ENV для integration.                                                   |
| `apps/worker/test/integration/search-reindex.spec.ts`       | End-to-end тест (реальные Postgres/Redis/Meili), 2 кейса.                      |
| `apps/worker/src/processors/__tests__/search-reindex.spec.ts` | Юнит-тест расширен (5 кейсов вместо 3).                                      |

## Гейты

| Гейт                                             | Статус    |
| ------------------------------------------------ | --------- |
| `pnpm --filter @avto05/worker typecheck`         | ✅ green  |
| `pnpm --filter @avto05/worker lint`              | ✅ green  |
| `pnpm --filter @avto05/worker test` (24 tests)   | ✅ green  |
| `pnpm --filter @avto05/worker test:integration`  | ✅ green (2/2) |
| Runtime smoke (`scripts/smoke-reindex.ts`)       | ✅ документ в Meili, без «Custom Id cannot contain :» |

## ENV

Новых ENV **не добавлено**. `MEILI_HOST` и `MEILI_MASTER_KEY` уже присутствуют
в `.env.example` / `.env` с Phase 1.

## Контракты

### BullMQ очередь `listing.promotion-changed`

Без изменений. Payload (издатель — трек J `payment-applied.processor.ts`):

```ts
{
  listingId: string,
  promotionType: 'BOOST' | 'HIGHLIGHT' | 'TOP' | 'PREMIUM' | null,
  promotedUntil: string | null,   // ISO-8601 UTC
  reason: 'PAID' | 'EXPIRED' | 'REFUNDED',
}
// jobId: `promo-<listingId>-<promotedUntilISO|null>`
```

Теперь у очереди есть реальный консьюмер. Источник правды для документа —
БД: процессор перечитывает Listing (select id, shortId, title, description,
status, brand/model/region/city id+name, year, price, bodyType, fuelType,
transmission, drive, promotionType, promotedUntil, createdAt) — payload
используется только для trace/логирования.

### Индекс `listings` (новый внешний контракт)

Настройки в `apps/worker/src/search/listing-index.ts`:

- **primaryKey**: `id`
- **searchableAttributes**: `title`, `description`, `brand.name`, `model.name`
- **filterableAttributes**: `status`, `brandId`, `modelId`, `year`,
  `priceAmount`, `regionId`, `cityId`, `bodyType`, `fuelType`,
  `transmission`, `driveType`, `promotionType`
- **sortableAttributes**: `createdAt`, `priceAmount`, `promotionRank`
- **rankingRules**: `promotionRank:desc`, `words`, `typo`, `proximity`,
  `attribute`, `sort`, `exactness`

Формат документа — `ListingDocument` из `listing-document.ts`.
`promotionRank` вычисляется как `BOOST=1, HIGHLIGHT=2, TOP=3, PREMIUM=4`,
с обнулением при истёкшем `promotedUntil`. Документ остаётся в индексе
(даже при `promotionType=null`) — удалением занимается отдельный цикл.

## Точки интеграции для других треков

- **Трек J (Billing)** — продолжает эмитить `listing.promotion-changed`
  из `payment-applied.processor`. Дополнительных действий не требуется.
- **Трек A (Search API, `/v1/listings`)** — при переводе GET `/listings`
  на Meili использовать тот же `MeiliClient`/`LISTINGS_INDEX` и те же
  filterable/sortable поля. Расширение scope (новые фильтры / поисковые
  атрибуты) — отдельный PR с пометкой `[contract-change]`, потому что
  меняет ranking и ломает существующие запросы.
- **Трек C (Listings CRUD)** — **TODO**: эмитить job в ту же очередь
  `listing.promotion-changed` (либо в будущую `listing.changed`)
  при create/update/delete листинга, чтобы индекс синхронно обновлялся.
  Сейчас документ обновляется только при промо-событиях; CRUD-изменения
  без промо остаются stale в Meili. Контракт пока не меняем, это
  отдельная итерация.

## Pending

- **timedecay promotionRank** внутри активного окна (`promotedUntil` в
  будущем → всегда max-rank этого типа). Линейное / экспоненциальное
  затухание даст более честное ранжирование — отложено в **Phase 3.5
  или позже**.
- **Полная переиндексация `listings`** (бэкфилл из Postgres) — не
  реализовано; `setup-meili-index.ts` только настраивает schema.
  Понадобится отдельный script `reindex-all.ts` для первого заполнения
  prod и переливок при миграциях схемы. Приоритет поднимется, когда
  трек A начнёт использовать Meili.
- **Удаление документов при ARCHIVED/SOLD/DELETED** — сейчас процессор
  всегда `updateDocuments`. Трек C должен добавить эмит job'а с
  специальным `reason: 'DELETED'` и расширить handler
  (`deleteDocument(id)`). Контракт-change, делаем в Phase 3 трека C.

## Запуск

```bash
# 1. Поднять инфру
docker compose -f infra/compose/dev.yml --env-file .env up -d

# 2. Создать/обновить индекс
pnpm --filter @avto05/worker setup:meili

# 3. Гейты
pnpm --filter @avto05/worker typecheck
pnpm --filter @avto05/worker lint
pnpm --filter @avto05/worker test
pnpm --filter @avto05/worker test:integration

# 4. Smoke (runtime)
cd apps/worker && node --env-file=../../.env --import tsx/esm scripts/smoke-reindex.ts
```

## Deviations

1. **`:` в jobId ISO-timestamp** — §17b.5 запрещает `:` в кастомных
   jobId, но существующий продюсер
   `apps/worker/src/processors/billing/payment-applied.processor.ts:118`
   формирует jobId через `applied.promotedUntil?.toISOString()`
   (содержит `:` в HH:MM:SS). Runtime-smoke подтверждает, что BullMQ
   5.34 такие jobId **принимает** (ошибки «Custom Id cannot contain :»
   не возникает). Формат унаследован от Phase 2.5, менять его — зона
   трека J, не D. Текущий консьюмер следует тому же формату для
   идемпотентности.
2. **`tsx` для standalone-скриптов** — AGENT_GUIDE §17a требует
   `@swc-node/register` для NestJS-apps из-за esbuild #257
   (emitDecoratorMetadata). `scripts/setup-meili-index.ts` и
   `scripts/smoke-reindex.ts` — чистый ESM без декораторов / NestJS DI,
   `tsx` здесь безопасен. Явно помечено в шапке скриптов.
