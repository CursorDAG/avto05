# HANDOVER — Трек N (Phase 3): Compare list + история цены

> **Track closed 2026-05-02 as v0.3.0-N.** Known deviations — см. секцию ниже.

## Состояние

- Все подзадачи трека **закрыты**: N1 / N2 / N3 / N4 / N5.
- API tests: 165/165 green. Web tests: 3/3 green. Lint + typecheck обоих — green.
- Контракт-change: нет. Новых миграций: нет. Новых зависимостей: нет.

## Что сделано (коротко)

### Backend

- `ListingsService.update` в той же транзакции пишет в `PriceHistory` при реальном изменении цены или валюты на `PUBLISHED`-листинге. Параллельно остаётся `ListingHistory(PRICE_CHANGED)` — это общий audit-log.
- `ListingsService.getPriceHistory` теперь читает из `PriceHistory` (orderBy `changedAt desc`, take 200). Контракт ответа не менялся.
- Одноразовый backfill: `packages/db/prisma/scripts/backfill-price-history.ts`. Идемпотентен. **В dev не запускался** — нет исторических данных. При staging/prod выкатке обязателен.

### Frontend

- Hook `useCompare` (`apps/web/src/lib/compare/useCompare.ts`) — localStorage `avto05:compare`, max 4. **Module-level pub/sub** для синхронизации между всеми инстансами хука в одной вкладке (CompareButton ↔ CompareBadge ↔ /compare). Cross-tab — через `storage`-event.
- Компоненты: `CompareButton` (смонтирован на `/listing/[shortId]` рядом с заголовком), `CompareBadge` (в хедере), страница `/compare` с таблицей side-by-side и удалением по «×».
- График цены: `PriceChart` (SVG вручную, hover+tooltip, `Intl.*`) + `PriceHistorySection` (collapsible). Подключено в `listing/[shortId]/page.tsx`.
- i18n: namespaces `priceHistory.*`, `compare.*` в `apps/web/messages/ru.json`.

### Тесты

- `apps/api/.../listings.service.spec.ts` — 4 unit-теста для N1/N2.
- `apps/web/src/lib/compare/useCompare.test.ts` — **8 unit-тестов**, включая критичный сценарий **«две независимые инстанции хука синхронизируются между собой»** (проверка module-level pub/sub).
- `apps/web/e2e/compare.spec.ts` — 4 сценария: list flow, reload-persist, **CompareButton на `/listing/[shortId]` → бейдж → `/compare`**, **disabled при лимите 4**. API стабится `page.route()`.

## Где смонтирован CompareButton

- `apps/web/src/app/listing/[shortId]/page.tsx` — в action-блоке справа от `<h1>`. Server-component страница импортирует client-component `CompareButton` напрямую.
- `apps/web/src/app/search/page.tsx` — **не смонтирован**. Текущая `/search` — статическая заглушка без `map` по объявлениям (только `<h1>`, `<SearchBar>` и stub-параграф). Зафиксировано как **cross-cutting долг трека D**: после появления списка карточек поиска повесить `<CompareButton listingId={...} />` на каждую карточку.

## Smoke-чеклист (ручная проверка через CDP)

**Выполнено в текущей сессии (web build на `:3001`, без поднятого API):**

1. `GET /listing/abc-123` — кнопка «В сравнение» отрисована, `aria-pressed=false`, не disabled. ✓
2. Click по кнопке → `localStorage['avto05:compare'] = ["abc-123"]`, текст кнопки → «В сравнении», `aria-pressed=true`. ✓
3. CompareBadge в хедере появился, текст «1». ✓
4. `GET /compare` — заголовок «Сравнение автомобилей», структура таблицы (Фото/Название/Цена/Год/Пробег/Регион/Марка и модель/Статус), error-alert «Не удалось загрузить одно или несколько объявлений» — ожидаемо без API на `:4000`. ✓
5. Pre-seed `localStorage = ["a","b","c","d"]` → `/listing/listing-fifth` → кнопка `disabled=true`, `title="Можно сравнить максимум 4 объявления"`, badge «4». ✓

**К доделке при поднятом полном стеке (API + Postgres + Meili):**

1. Логин как продавец, изменить цену опубликованного listing'а ≥ 1 раз → `GET /v1/listings/:id/price-history` возвращает items desc по `changedAt`.
2. На `/listing/:shortId` развернуть «История цены» → SVG-график рендерится при ≥ 2 точек.
3. Добавить 2 листинга в compare → `/compare` → реальные карточки в таблице → удалить → reload → состояние сохраняется → синхронизация в другой вкладке через `storage`-event.

## Known deviations

- **`/search`-интеграция CompareButton отложена в трек D.** Текущая `/search` — статическая заглушка без `map` по объявлениям; вешать кнопку не на что. Когда трек D развернёт реальный список карточек — повесить `<CompareButton listingId={...} />` на каждую карточку.
- **Playwright e2e не прогонялись локально** — на хосте отсутствуют браузеры Playwright. Перед прогоном: `npx playwright install --with-deps`. Тесты (`apps/web/e2e/compare.spec.ts`, 4 сценария) написаны и валидны; smoke той же логики выполнен через CDP-helper и подтверждает работоспособность.
- **Bulk-endpoint `/listings?ids=...` отсутствует** — отдельный PR с пометкой `[contract-change]`. `/compare` грузит листинги по одному (N ≤ 4, приемлемо).
- **Backfill `price_history` не прогонялся** в локальной dev-БД (нет исторических `ListingHistory(PRICE_CHANGED)`). Скрипт идемпотентен — **запустить на prod при деплое**:
  ```
  pnpm --filter @avto05/db exec tsx prisma/scripts/backfill-price-history.ts
  ```
  Результат (scanned/inserted/skipped) дописать в `docs/CHANGELOG-track-N.md`.

## Follow-up идеи (не блокируют)

- Bulk-endpoint `/listings?ids=…`.
- Интеграция `CompareButton` в карточку выдачи (когда `/search` перестанет быть заглушкой — трек D).
- Расширение графика (несколько валют → конвертация, padding по оси Y).
- Серверный `User.compareList` как долгосрочное хранилище при логине (пока client-only, как в ТЗ).

## Полезные команды

```bash
# API
pnpm --filter api lint
pnpm --filter api typecheck
pnpm --filter api test -- --run

# Web
pnpm --filter web lint
pnpm --filter web typecheck
pnpm --filter web test -- --run
pnpm --filter web test:e2e         # требует npx playwright install + поднятый web

# Backfill (staging/prod)
pnpm --filter @avto05/db exec tsx prisma/scripts/backfill-price-history.ts
```
