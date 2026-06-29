# CHANGELOG — Track D / Phase 3 (Meilisearch real indexing)

Дата: 2026-05-01.

## Meilisearch — реальная индексация

Закрыт pending из HANDOVER-phase-2.5.md «Meilisearch — реальная индексация
(трек D Phase 3)». `apps/worker/src/processors/search-reindex.processor.ts`
больше не stub: при каждом job'е `listing.promotion-changed` процессор
перечитывает Listing из БД, собирает `ListingDocument` и вызывает
`Meilisearch.index('listings').updateDocuments([doc])`.

### Добавлено

- Зависимость `meilisearch@^0.46.0` в `apps/worker/package.json`
  (совместима с сервером Meilisearch v1.10, зафиксированным в
  `infra/compose/dev.yml`).
- `apps/worker/src/search/meili-client.ts` — DI-friendly фабрика
  `createMeiliClient` + `meiliConfigFromEnv` (читает `MEILI_HOST`,
  `MEILI_MASTER_KEY` из `process.env`, ENV уже были в `.env.example`
  с Phase 1, новых ENV нет).
- `apps/worker/src/search/listing-index.ts` — константы индекса
  `listings`: primaryKey, searchable/filterable/sortable attributes,
  rankingRules (`promotionRank:desc` первым, затем `words`, `typo`,
  `proximity`, `attribute`, `sort`, `exactness`).
  `computePromotionRank(promotionType, promotedUntil)` — мапа
  `BOOST→1, HIGHLIGHT→2, TOP→3, PREMIUM→4, null→0`, с обнулением ранга
  для истёкшего `promotedUntil` (документ остаётся в индексе).
- `apps/worker/src/search/listing-document.ts` —
  `buildListingDocument(listing)` собирает плоский JSON-документ по
  контракту индекса. `price` (Prisma `Decimal`) конвертируется в
  `priceAmount: number`.
- `apps/worker/scripts/setup-meili-index.ts` — one-shot idempotent
  migration-script: создаёт индекс `listings` либо обновляет settings.
  Запуск: `pnpm --filter @avto05/worker setup:meili`
  (`node --env-file=../../.env --import tsx/esm scripts/setup-meili-index.ts`).
- `apps/worker/src/main.ts` — инъекция `MeiliClient` в
  `createSearchReindexRuntime`.
- `apps/worker/vitest.integration.config.ts` +
  `apps/worker/test/integration/lib/setup-env.ts` +
  `apps/worker/test/integration/search-reindex.spec.ts` —
  интеграционный тест end-to-end (реальный Meili + Redis + Postgres),
  два кейса: активный TOP (rank=3) и истёкший BOOST (rank=0).
  `pnpm --filter @avto05/worker test:integration`.
- `apps/worker/scripts/smoke-reindex.ts` — runtime-smoke скрипт
  (создаёт листинг, кладёт job в очередь, поднимает worker, поллит
  Meili, печатает документ).

### Изменено

- Unit-тест `apps/worker/src/processors/__tests__/search-reindex.spec.ts`
  расширен: теперь проверяет корректный mapping полей и два
  rank=0-сценария (истёкший promo, `promotionType=null`).

### Контракты

- Контракт BullMQ-очереди `listing.promotion-changed` (payload
  `{ listingId, promotionType, promotedUntil, reason }`) — без
  изменений, трек J продолжает публиковать как раньше.
- Индекс `listings` — новый внешний контракт для трека A (Search API
  в `/v1/listings`) и треков ретрив-клиентов. Формат документа
  зафиксирован в `apps/worker/src/search/listing-document.ts`.

### Runtime smoke (2026-05-01)

```
[setup-meili-index] index "listings" created
[setup-meili-index] settings updated

$ curl -H "Authorization: Bearer …" http://localhost:7700/indexes/listings
{"uid":"listings","createdAt":"2026-05-01T18:40:37Z","primaryKey":"id"}

$ node scripts/smoke-reindex.ts
[smoke] created listing paoqbh7k962pjsdn6bg8hqhd
[smoke] BullMQ job added: promo-paoqbh7k962pjsdn6bg8hqhd-2026-05-08T18:48:32.750Z
INFO (180): promotion-changed: listing reindexed in Meilisearch
  {"promotionType":null,"promotionRank":0,"meiliTaskUid":10}
[smoke] document in Meili: { id, promotionRank:0, ... }

$ curl -H "Authorization: Bearer …" http://localhost:7700/indexes/listings/stats
{"numberOfDocuments":1,"isIndexing":false,"fieldDistribution":{...21 field...}}
```

Ни одного `Custom Id cannot contain :` в логах. JobId паттерн
`promo-<listingId>-<isoOrNull>` совпадает с издателем
(payment-applied.processor), идемпотентность сохранена.

### Pending

- timedecay promotionRank внутри активного окна (сейчас бинарно
  active vs expired) — отложено в Phase 3.5.
- полная переиндексация при `Listing` CRUD / удалении — сейчас
  индекс обновляется только по `listing.promotion-changed`. Трек C
  (Listings) должен эмитить такой же job на create/update/delete
  (контракт-change в будущем PR).

## closure phase-4 (2026-05-04) — CRUD reindex events

Закрыт pending «полная переиндексация при Listing CRUD / удалении»
из Phase 3. Очередь `listing.promotion-changed` теперь обслуживает
два сценария: promo-изменения от payment-applied (трек J) и CRUD
события от listings.service (трек C).

### Контракт-change (обратно совместимый)

- `ListingPromotionChangedPayload` (`packages/types/src/queues.ts`)
  расширен опциональным полем `action?: 'upsert' | 'delete'`. Default
  `'upsert'` — существующий издатель payment-applied продолжает
  работать без изменений, новое поле — opt-in для CRUD-ветки.
- `reason` расширен значением `'CRUD'` (не ломает prod-payload'ы
  payment-applied: они используют `'PAID' | 'EXPIRED' | 'REFUNDED'`).

### Добавлено (API)

- `apps/api/src/modules/listings/search-index-events.service.ts` —
  новый сервис-publisher, подключается к Redis напрямую (как
  `BillingEventsService`), поднимает `Queue<ListingPromotionChangedPayload>`
  на имени `listing.promotion-changed`. Error-safe: публикация в
  Redis в try/catch, упавший Bull не ломает CRUD ответ, дрейф
  закрывает backfill.
- `ListingsService` эмитит jobs в:
  - `update` — `action: 'upsert'`, только если
    status=PUBLISHED + не deletedAt + изменилось хотя бы одно из
    `INDEXED_UPDATE_KEYS` (title, description, price, currency, year,
    mileage, brandId, modelId, cityId, regionId, bodyType, fuelType,
    transmission, drive). Изменения служебных полей (lat/lng,
    color, ownersCount, vin…) не триггерят реиндекс.
  - `archive` / `markSold` — `action: 'delete'`, если прежний
    статус был PUBLISHED.
  - `softDelete` — `action: 'delete'`, если прежний статус был
    PUBLISHED. Для DRAFT/других — no-op (документа в индексе нет).

### Изменено (worker)

- `apps/worker/src/processors/search-reindex.processor.ts` —
  `handlePromotionChanged` теперь различает ветку `action === 'delete'`:
  вызывает `meili.listings().deleteDocument(listingId)` без
  перечитывания БД. Upsert-ветка без изменений. Возвращаемый тип
  расширен `{ deleted, taskUid }`.
- Unit-тест расширен двумя кейсами: `action=delete` (delete path,
  prisma не дёргается) и `action=upsert` (обратная совместимость с
  явным action).
- Integration-тест расширен end-to-end CRUD-roundtrip: upsert → ждём
  документа в Meili → delete → ждём отсутствия.

### Добавлено (tooling)

- `apps/worker/scripts/backfill-meili.ts` — идемпотентный backfill
  всех PUBLISHED/!deletedAt листингов в индекс. Батчи по 500, cursor
  по `id asc`, логи прогресса (processed/total, elapsed, eta) через
  pino. Команда: `pnpm --filter @avto05/worker backfill:meili`.
  npm-script добавлен в `apps/worker/package.json`. Использование:
  первичная синхронизация после выкатки Phase 4 + восстановление
  после дрейфа, если Redis/Bull упал и CRUD-события не дошли.

### Deviations

- **DRAFT→PUBLISHED (модерация) emit**: транзишн PUBLISHED происходит
  в worker-процессорах антифрода и admin-модуле (вне разрешённого
  scope трека). Этот PR добавляет лишь сторону listings.service
  (PUBLISHED→ARCHIVED/SOLD + soft-delete + update published).
  Pick-up моделаторских эмитов — отдельный cross-cutting PR.
  Текущий дрейф closing через `backfill:meili` cron (рекомендация).
- **Pre-existing typecheck ошибка в `src/blur/__tests__/blur.real-inference.spec.ts`**
  (self-referential `storage` object) — не связана с этим треком,
  файл вне моего scope. Зафиксирована в отчёте трека.

### Runtime smoke (2026-05-04)

```
$ pnpm --filter @avto05/worker backfill:meili
[backfill-meili] start total=<N> batchSize=500
[backfill-meili] batch indexed processed=<N>/<N> ...
[backfill-meili] done
```
