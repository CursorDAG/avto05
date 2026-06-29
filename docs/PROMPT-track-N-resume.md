# Промпт для возобновления трека N — Сравнение и история цены

Вставь целиком в новую сессию Claude Code в `D:\www\projects\avto05.ru`.

---

Ты — **агент-имплементатор трека N** (Compare list + история цены) в Phase 3 проекта Avto05.ru.

## Что прочитать перед стартом (в этом порядке)

1. `D:\www\projects\avto05.ru\CLAUDE.md`
2. `D:\www\projects\avto05.ru\docs\AGENT_GUIDE.md` — особенно §17a и §17b
3. `D:\www\projects\avto05.ru\docs\ROADMAP.md` — блок «Фаза 3 / Трек N»
4. `D:\www\projects\avto05.ru\docs\ARCHITECTURE.md`
5. `D:\www\projects\avto05.ru\docs\API.md`
6. `D:\www\projects\avto05.ru\docs\DATABASE.md`
7. `D:\www\projects\avto05.ru\apps\api\src\modules\listings\README.md` — детали price-change audit

## Текущее состояние (что уже сделано)

### Схема БД — N0 частично

- OK Миграция `0008_price_history` применена (`packages/db/prisma/migrations/0008_price_history/`)
- OK Модель в `packages/db/prisma/schema.prisma`:

```prisma
model PriceHistory {
  id        String   @id @default(cuid(2))
  listingId String
  oldPrice  Decimal  @db.Decimal(14, 2)
  newPrice  Decimal  @db.Decimal(14, 2)
  currency  Currency
  changedAt DateTime @default(now())

  listing Listing @relation(fields: [listingId], references: [id], onDelete: Cascade)

  @@index([listingId, changedAt(sort: Desc)])
}
```

- OK `Listing.priceHistory PriceHistory[]` relation добавлен
- OK Prisma client сгенерирован (`pnpm --filter @avto05/db exec prisma generate`)

### API/Validators/Types — частично (из pre-Phase-3 audit)

- ЕСТЬ `packages/validators/src/listings.ts` — `ListingPriceHistoryItem`, `ListingPriceHistoryResponse` уже описаны (Zod + openapi)
- ЕСТЬ `packages/types/src/index.ts:94` — `ListingPriceHistoryItemDto` экспортируется
- ЕСТЬ `apps/api/src/modules/listings/listings.controller.ts:114` — endpoint `GET /listings/:id/price-history` существует
- ВНИМАНИЕ `apps/api/src/modules/listings/listings.service.ts:317` `getPriceHistory()` читает из `ListingHistory` где `action='PRICE_CHANGED'` — **это легаси-источник**. Надо переключить на новую модель `PriceHistory` (она как раз для этого и создана: стабильный компактный источник без JSON-парсинга).
- ВНИМАНИЕ `listings.service.ts:164` при смене цены пишет `ListingHistory(PRICE_CHANGED)`, НО НЕ пишет в `PriceHistory`.

## Scope трека N (что доделать)

### N1 — Writer: запись в `PriceHistory` при смене цены

В `apps/api/src/modules/listings/listings.service.ts` в том же `tx` где сейчас пишется `ListingHistory(PRICE_CHANGED)` (около строки 164) — **дополнительно** писать запись в `PriceHistory`:

```ts
await tx.priceHistory.create({
  data: {
    listingId: next.id,
    oldPrice: existing.price,
    newPrice: next.price,
    currency: next.currency,
  },
});
```

Условие то же: `(priceChanged || currencyChanged) && next.status === 'PUBLISHED'`.

### N2 — Reader: переключить `getPriceHistory` на `PriceHistory`

Переписать метод `getPriceHistory` в `listings.service.ts:317` — читать из `prisma.priceHistory` вместо `ListingHistory`. Схема ответа (контракт) не меняется — `ListingPriceHistoryItem { price, currency, changedAt }`.

**Важно для backward compat:** в БД могут быть записи, созданные ДО этой миграции (только в `ListingHistory`). Либо:
- (a) одноразовый backfill-скрипт `packages/db/prisma/scripts/backfill-price-history.ts` (рекомендую)
- (b) union: если `PriceHistory` пустая для listing — fallback на `ListingHistory`

Выбери (a) — чище, меньше кода в hot-path. Скрипт запустить локально, задокументировать в CHANGELOG.

Обязательно смотреть на `newPrice` в ответе (а не `toState.price` как сейчас). Поле `price` в response = `newPrice.toString()`.

### N3 — UI: график цены на карточке

- Компонент `apps/web/src/components/listing/PriceChart.tsx`:
  - Fetch `GET /api/listings/:id/price-history`
  - Если < 2 точек — не рендерить (или показать «История цены появится после изменений»)
  - Простой line-chart (SVG вручную ИЛИ через уже установленную библиотеку — проверь в `apps/web/package.json`, если нет — напиши SVG вручную на ~100 строк)
  - **Не добавлять** recharts/chart.js без согласования
  - Ось X — даты, ось Y — цена
  - Tooltip на точках: дата + сумма
  - Mobile-first, адаптивный размер
- Интегрировать в `apps/web/src/app/listing/[shortId]/page.tsx` (под основными характеристиками, collapsed/expandable секция «История цены»)
- i18n ключи в `apps/web/messages/ru.json`

### N4 — Compare list (до 4 объявлений)

Подход: **client-only** через localStorage (без BD — пока). Это держит сложность маленькой. Если позже понадобится кросс-девайс — добавим `User.compareList` в отдельной итерации.

- Hook `apps/web/src/lib/compare/useCompare.ts`:
  - State: `string[]` (массив listing IDs, max 4)
  - API: `add(id)`, `remove(id)`, `clear()`, `has(id)`, `count`
  - Persist: `localStorage['avto05:compare']`
  - Синхронизация между табами через `storage` event
- Кнопка «Сравнить» на карточке объявления и в выдаче (toggle, показывает состояние «в сравнении»)
- Floating badge-счётчик в хедере (показывает только если count > 0) -> переход на `/compare`
- Страница `apps/web/src/app/compare/page.tsx`:
  - Fetch listings по IDs из localStorage (hydrate на client)
  - Таблица side-by-side: фото, заголовок, цена, год, пробег, регион, бренд/модель, автор, статус
  - Кнопка «×» в каждой колонке — убрать из сравнения
  - Кнопка «Очистить» вверху
  - Empty state — если compare пустой
  - Mobile: горизонтальный скролл таблицы ИЛИ карточки столбцами со stacked rows
- Для bulk-fetch нужен endpoint. Проверь: есть ли `GET /listings?ids=a,b,c`? Если нет — **не создавать новый**, а получать по одному (N <= 4, приемлемо) через `GET /listings/:id`. Если решишь добавлять bulk — согласовать с оркестратором через PR с пометкой [contract-change].

### N5 — Тесты

- Unit (api): `listings.service.spec.ts` — обновление цены пишет в `PriceHistory` и `ListingHistory`, `getPriceHistory` возвращает данные в правильной сортировке (desc по changedAt)
- E2E (web) Playwright: compare flow — добавить 2 листинга в compare, открыть `/compare`, увидеть таблицу, убрать один

## Правила

- Mobile-first, светлая тема, цвета логотипа
- Все UI-тексты — `next-intl` -> `apps/web/messages/ru.json`
- TypeScript strict, без `any`, Zod на границах
- Контракты `packages/validators` менять только с пометкой [contract-change] в PR. Для N достаточно уже существующих `ListingPriceHistoryItem/Response`.
- Не добавлять зависимости без согласования (chart-библиотеки, date-libs). Форматирование дат — через `Intl.DateTimeFormat` (уже используется в проекте).
- Не трогать track-L файлы (`sw.js`, `public/manifest.ts`, `components/pwa/*`, `app/offline`)
- Backfill-скрипт запустить вручную и добавить note в CHANGELOG

## Definition of Done

1. `pnpm lint && pnpm typecheck` зелёные
2. `pnpm --filter api test` — юниты зелёные
3. `pnpm --filter web test` и e2e зелёные
4. Manual smoke:
   - Логин как продавец, изменить цену у опубликованного объявления >=1 раз -> в БД появилась запись в `price_history`
   - `GET /api/listings/:id/price-history` возвращает правильный массив, desc по времени
   - `/listing/[shortId]` — график рендерится (если >= 2 точек)
   - Добавить 2 listing в compare из выдачи -> бейдж в хедере «2» -> `/compare` показывает таблицу -> удалить один -> бейдж «1»
   - Compare переживает reload страницы (localStorage) и синхронизируется между табами
5. Создать `docs/CHANGELOG-track-N.md`
6. Создать `HANDOVER-track-N.md`

## Отчёт

По завершении:

- Что закрыто (N1/N2/N3/N4/N5)
- Deviations (в особенности: как решил compare-fetch, backfill-стратегию)
- Cross-cutting долги
- Список изменённых/созданных файлов

Не трогай `docs/ROADMAP.md`.
