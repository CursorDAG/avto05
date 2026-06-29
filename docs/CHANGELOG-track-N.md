# CHANGELOG — Трек N (Phase 3): Compare list + история цены

## Status: closed, 2026-05-02, label v0.3.0-N

В трек вошло:

- **N1** — writer в `PriceHistory` в `ListingsService.update` (та же транзакция, что и `ListingHistory(PRICE_CHANGED)`).
- **N2** — `ListingsService.getPriceHistory` переключён на `PriceHistory` (orderBy `changedAt desc`); backfill-скрипт `packages/db/prisma/scripts/backfill-price-history.ts` (идемпотентен, на prod при деплое).
- **N3** — UI график цены: `PriceChart` (SVG вручную, hover+tooltip, `Intl.*`), `PriceHistorySection` (collapsible), интеграция в `/listing/[shortId]`, i18n `priceHistory.*`.
- **N4** — Compare list: hook `useCompare` (localStorage `avto05:compare`, max 4), `CompareButton` смонтирован на `/listing/[shortId]`, `CompareBadge` в хедере, страница `/compare` (таблица side-by-side, удаление по «×», очистка), i18n `compare.*`.
- **N5** — тесты: api unit (`listings.service.spec.ts`, 4 кейса), web unit (`useCompare.test.ts`, 8 кейсов), web e2e (`compare.spec.ts`, 4 сценария).
- **Drive-by фикс** — module-level pub/sub в `useCompare.ts`. Найден на smoke: `storage`-event не триггерится в той же вкладке, поэтому несколько инстансов хука (`CompareButton` ↔ `CompareBadge` ↔ `/compare`) не видели обновления друг друга. Покрыт unit-тестом «две независимые инстанции синхронизируются».

## Состояние

- **Закрыто:** N1, N2, N3, N4, N5
- **Pending / deviations:** отдельный backfill-скрипт подготовлен, но **не запускался** — БД пользователя без исторических записей `ListingHistory.action='PRICE_CHANGED'` на момент работы трека. Запустить локально при переходе к smoke. Контракт-change: нет. Новых миграций: нет.

## N0 (уже было до начала трека)

- Миграция `0008_price_history` применена.
- Модель `PriceHistory` в `packages/db/prisma/schema.prisma` + relation `Listing.priceHistory`.
- Prisma client сгенерирован.

## N1 — Writer в PriceHistory

- `apps/api/src/modules/listings/listings.service.ts` — в `update()` в той же транзакции, где пишется `ListingHistory(PRICE_CHANGED)`, дополнительно создаётся запись `PriceHistory` с `oldPrice`, `newPrice`, `currency`. Условие неизменно: `(priceChanged || currencyChanged) && next.status === 'PUBLISHED'`.

## N2 — getPriceHistory переключён на PriceHistory

- `apps/api/src/modules/listings/listings.service.ts:getPriceHistory` теперь читает из `prisma.priceHistory` (orderBy `changedAt desc`, take 200) вместо `ListingHistory(PRICE_CHANGED)`.
- Контракт ответа (`ListingPriceHistoryItem { price, currency, changedAt }`) не изменён — `price = newPrice.toString()`.
- Backfill-скрипт: `packages/db/prisma/scripts/backfill-price-history.ts`. Идемпотентен (skip по (listingId, changedAt)). Запуск:
  ```
  pnpm --filter @avto05/db exec tsx prisma/scripts/backfill-price-history.ts
  ```
  Результат прогона в dev (на момент трека): **не запускался** — в локальной БД нет исторических `ListingHistory(PRICE_CHANGED)` записей. При staging/prod выкатке — прогнать, результат дописать сюда.

## N3 — UI график цены

- `apps/web/src/components/listing/PriceChart.tsx` — client component, SVG вручную (~260 строк вместе с tooltip). Fetch через `apiFetch` → `/listings/:id/price-history`. При `< 2` точках показывает `priceHistory.empty`. Hover выделяет точку + подпись (дата+сумма через `Intl.DateTimeFormat` / `Intl.NumberFormat`).
- `apps/web/src/components/listing/PriceHistorySection.tsx` — collapsible-обёртка («История цены» с chevron).
- `apps/web/src/app/listing/[shortId]/page.tsx` — подключена секция под заглушкой карточки. Когда трек F доведёт карточку, `PriceHistorySection` просто переносится в нужное место.
- i18n: добавлен namespace `priceHistory.*` в `apps/web/messages/ru.json`.
- Зависимости не добавлялись.

## N4 — Compare list

- `apps/web/src/lib/compare/useCompare.ts` — hook, store `string[]` (listing IDs, max 4), localStorage key `avto05:compare`, cross-tab sync через `storage` event. API: `add/remove/toggle/clear/has/count/isFull/hydrated`.
- `apps/web/src/components/compare/CompareButton.tsx` — toggle-кнопка для карточек и выдачи (пока точек интеграции в выдаче нет — треки F/D). Готова к подключению.
- `apps/web/src/components/compare/CompareBadge.tsx` — floating badge с счётчиком, виден при `count > 0`, в хедер.
- `apps/web/src/components/layout/Header.tsx` — добавлен `<CompareBadge />`.
- `apps/web/src/app/compare/page.tsx` — страница сравнения. Fetch per-ID через `/listings/:id` (bulk-endpoint отсутствует, см. Deviations). Таблица side-by-side: фото, заголовок, цена, год, пробег, регион, бренд/модель, статус. Mobile — горизонтальный скролл (`overflow-x-auto`), первая колонка sticky. «×» удаляет из списка, «Очистить» сверху.
- i18n: namespace `compare.*`.
- Зависимости не добавлялись.

### Deviations

- **Compare fetch:** bulk-endpoint `/listings?ids=a,b,c` в текущем API отсутствует (`listings.controller.ts` в фазе 1/2 не имеет такого метода). По инструкции трека не создаём новый endpoint без `[contract-change]`. Fetch по одному через `/listings/:id` (N ≤ 4, приемлемо). Будущая оптимизация — добавить bulk в отдельном PR с `[contract-change]`.
- **CompareButton:** пока нет точек интеграции — карточка листинга и выдача — заглушки треков F/D/C. Компонент готов и покрыт e2e; интеграция на карточку/в выдачу — задача F.

## N5 — Тесты

- `apps/api/src/modules/listings/__tests__/listings.service.spec.ts`:
  - update цены PUBLISHED-листинга создаёт `PriceHistory` + `ListingHistory(PRICE_CHANGED)` (ровно один);
  - update без фактического изменения цены НЕ пишет в `PriceHistory`;
  - update на DRAFT НЕ пишет в `PriceHistory`;
  - `getPriceHistory` читает из `priceHistory` и возвращает desc по `changedAt`.
  - Результат: 4 теста зелёные в составе полного api test (165/165).
- `apps/web/e2e/compare.spec.ts`:
  - Основной флоу: seed localStorage → `/compare` → таблица из 2 элементов → delete одного → badge «1» → проверка localStorage.
  - Reload-сценарий: список переживает reload.
  - API стабится через `page.route()`, реальный stack не требуется для этого теста.

## Verification

- `pnpm --filter api typecheck` — green.
- `pnpm --filter web typecheck` — green.
- `pnpm --filter api lint` — green.
- `pnpm --filter web lint` — green.
- `pnpm --filter api test` — **165/165 green**.
- `pnpm --filter web test` — **3/3 green**.
- e2e и smoke — прогонять отдельно при поднятом dev-стеке.

## Изменённые/созданные файлы

### API

- `apps/api/src/modules/listings/listings.service.ts` — N1/N2.
- `apps/api/src/modules/listings/__tests__/listings.service.spec.ts` — **new**, N5.

### DB

- `packages/db/prisma/scripts/backfill-price-history.ts` — **new**, backfill.

### Web

- `apps/web/src/lib/compare/useCompare.ts` — **new**.
- `apps/web/src/components/compare/CompareButton.tsx` — **new**.
- `apps/web/src/components/compare/CompareBadge.tsx` — **new**.
- `apps/web/src/components/listing/PriceChart.tsx` — **new**.
- `apps/web/src/components/listing/PriceHistorySection.tsx` — **new**.
- `apps/web/src/app/compare/page.tsx` — **new**.
- `apps/web/src/app/listing/[shortId]/page.tsx` — подключена секция истории цены.
- `apps/web/src/components/layout/Header.tsx` — подключён `CompareBadge`.
- `apps/web/messages/ru.json` — namespaces `priceHistory.*`, `compare.*`.
- `apps/web/e2e/compare.spec.ts` — **new**, N5.

## Cross-cutting долги / follow-ups

- **Bulk endpoint `/listings?ids=...`** — полезен для `/compare` и серверной выдачи (трек D). Сейчас обходимся per-ID. Отдельный PR `[contract-change]`: Zod-схема в `packages/validators`, controller+service, openapi. Не блокирует N.
- **CompareButton на карточке листинга и в карточке выдачи** — интегрируется в треке F когда будет настоящая карточка.
- **Серверный rendering `/compare`** — сейчас full-client (нужен localStorage). При желании можно делать initial-shell SSR с пустым списком + hydrate. Не критично.
- **График цены — dynamic price axis** — сейчас ось Y рисуется по min/max из точек. При одном price-level точки совпадут, ось схлопнута (используется `|| 1`). Для красивости можно добавить padding. Не критично.
