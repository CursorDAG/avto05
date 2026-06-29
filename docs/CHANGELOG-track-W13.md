# Changelog — track W13 (Parts Web UI)

Дата: 2026-05-11.
Зависит от: W11 (foundation), W12 (API), W14 (dealer type — без конфликтов).

## Что добавлено

### 1. Форма подачи запчасти `/listing/new?kind=part|wheel`
- Шаг 0 — `KindSelector` (Авто / Запчасть / Шины и диски).
- Шаг 1 — двухуровневый `PartsCategoryPicker` (parents → children) на основе
  `GET /v1/categories` с фильтрацией по корню `parts`.
- Шаг 2 — `CompatibilityPicker`:
  - VIN-поле с валидацией `[A-HJ-NPR-Z0-9]{17}` и debounced lookup
    через `GET /v1/parts/vehicle-by-vin/:vin`. Авто-заполнение совместимости.
  - Кнопка очистки. Ручной cascading dropdowns brand → model → generation
    + годы. Удаление/добавление записей.
- Шаг 3 — `AttributesForm`:
  - Базовые поля для всех PART/WHEEL: `partCondition` (обязательное),
    `partOriginality`, `partNumber` (с превью нормализации через
    `normalizePartNumber()` из W11), `partBrand`.
  - Для kind=WHEEL — расширенный набор шин/дисков (diameter, width,
    profile, loadIndex, speedIndex, season, pcd, offset). Валидация на
    submit через `wheelTireSchema` из W11.
- Шаг 4 — title, description, price+currency, region+city.
- Submit: payload собирается в формате `partListingCreateSchema` (W11),
  отправляется через `listingsApi.create()`. Toast-успех + редирект на
  `/listing/[shortId]`.

### 2. Поиск `/search?kind=PART|WHEEL`
- `KindToggle` над фильтрами (radio-toggle Авто/Запчасти, синк с URL `?kind=`).
- При активном `kind=PART|WHEEL` рендерится `PartsSearchFilters`:
  - Категория (плоский dropdown с двух-уровневой иерархией),
  - Совместимость brand → model (cascading),
  - Состояние (checkboxes 4 enum),
  - Оригинальность (checkboxes 4 enum),
  - Артикул (input — exact match),
  - Бренд запчасти (input — contains).
- Все параметры пробрасываются в `/v1/listings` через расширенный
  `ListingsQueryParams`.

### 3. Детальная карточка `/listing/[shortId]` — блок `PartsBlocks`
- Условный рендер для `kind=PART|WHEEL`.
- Состояние, оригинальность, артикул (через `PartNumberChip` с
  copy-to-clipboard), производитель.
- Блок «Подходит к авто» — chip-ы совместимых моделей. Каждый кликабельный
  → `/search?kind=PART&compatibleBrandId=&compatibleModelId=`.
- Для WHEEL — таблица параметров шин/дисков из `attributes`.
- JSON-LD: для PART/WHEEL → `schema.org/Product` (вместо `Vehicle`).

### 4. Витрина `/parts`
- Server component, `revalidate: 300` (5 мин).
- Server-side fetch `GET /v1/categories`, извлечение корня `parts`.
- Grid тайлов 2×N (mobile) / 4×N (desktop) первого уровня.
- SEO meta-title / canonical.

### 5. Главная — секция «Запчасти и разборки»
- `HomePartsSection` (server) под блоком популярных городов.
- Горизонтальный snap-scroll топ-5 категорий + ссылка `Все категории` → `/parts`.
- 5 свежих листингов `kind=PART` через `/v1/listings?kind=PART&limit=5`.

### 6. Профиль продавца — табы Авто / Запчасти
- Параллельный fetch `GET /users/:id/listings` (back-compat — все типы)
  и `GET /v1/listings?authorId=:id&kind=PART` (parts-only).
- `SellerListingsTabs` — табы рендерятся только если есть оба типа;
  иначе single feed (текущее поведение).
- Не трогает `DealerTypeBadge` (W14).

### 7. i18n
- Новый namespace `parts.*` в `apps/web/messages/ru.json` (все тексты UI
  трека).

### 8. Storybook
- 5 stories в `packages/ui/src/components/`:
  - `PartConditionBadge.stories.tsx` (4 enum + AllVariants)
  - `PartNumberChip.stories.tsx` (Short, Long)
  - `PartsCategoryCard.stories.tsx` (Engine, Brakes, WheelsTires, Grid)
  - `KindSelector.stories.tsx` (Vehicle, Part, Wheel)
  - `CompatibilityPicker.stories.tsx` (Empty, SingleItem, MultipleItems, VinDecoded)
- Презентационные shells компонентов добавлены в `packages/ui` и
  экспортированы из `packages/ui/src/index.ts`. i18n-обёртки живут в
  `apps/web/src/components/parts/` (паттерн W14).

### 9. Playwright e2e
- `apps/web/e2e/parts.spec.ts`:
  - `/parts` → витрина рендерит тайлы, клик переводит на правильный search-URL.
  - `/search` → KindToggle переключает в parts-режим, parts-фильтры видимы.
  - `/listing/new` → шаг 0 (KindSelector) видим.

## Файлы

### Новые

#### apps/web — UI компоненты
- `apps/web/src/components/parts/index.ts`
- `apps/web/src/components/parts/PartConditionBadge.tsx` (i18n-обёртка)
- `apps/web/src/components/parts/PartNumberChip.tsx`
- `apps/web/src/components/parts/KindSelector.tsx`
- `apps/web/src/components/parts/CompatibilityPicker.tsx`
- `apps/web/src/components/parts/PartsCategoryPicker.tsx`
- `apps/web/src/components/parts/PartsCategoryCard.tsx`
- `apps/web/src/components/parts/AttributesForm.tsx`

#### apps/web — listing form
- `apps/web/src/components/listing/CreatePartListingForm.tsx`
- `apps/web/src/app/listing/new/_NewListingClient.tsx`

#### apps/web — pages / sections
- `apps/web/src/app/parts/page.tsx`
- `apps/web/src/app/_components/HomePartsSection.tsx`
- `apps/web/src/app/listing/[shortId]/_components/PartsBlocks.tsx`
- `apps/web/src/app/users/[id]/_components/SellerListingsTabs.tsx`
- `apps/web/src/app/search/_components/PartsSearchFilters.tsx`

#### apps/web — API client
- `apps/web/src/lib/api/parts.ts`

#### packages/ui — презентационные компоненты + stories
- `packages/ui/src/components/PartConditionBadge.tsx`
- `packages/ui/src/components/PartConditionBadge.stories.tsx`
- `packages/ui/src/components/PartNumberChip.tsx`
- `packages/ui/src/components/PartNumberChip.stories.tsx`
- `packages/ui/src/components/PartsCategoryCard.tsx`
- `packages/ui/src/components/PartsCategoryCard.stories.tsx`
- `packages/ui/src/components/KindSelector.tsx`
- `packages/ui/src/components/KindSelector.stories.tsx`
- `packages/ui/src/components/CompatibilityPicker.tsx` (presentational preview)
- `packages/ui/src/components/CompatibilityPicker.stories.tsx`

#### Тесты
- `apps/web/e2e/parts.spec.ts`

#### Документация
- `docs/CHANGELOG-track-W13.md` (этот файл)

### Изменённые

- `apps/web/messages/ru.json` — добавлен namespace `parts.*`.
- `apps/web/src/lib/api/listings.ts` — `ListingsQueryParams` расширен
  parts-полями (kind, partCategorySlug, partCondition[], partOriginality[],
  partNumber, partBrand, compatibleBrandId, compatibleModelId).
- `apps/web/src/app/search/_lib/filters.ts` — добавлены KINDS,
  PART_CONDITIONS, PART_ORIGINALITIES; SearchFilters расширен parts-полями;
  parseSearchFilters / filtersToQueryParams / filtersToUrlSearchParams /
  countActiveFilters обновлены.
- `apps/web/src/app/search/_components/SearchPageClient.tsx` — KindToggle
  + условный рендер PartsSearchFilters.
- `apps/web/src/app/listing/new/page.tsx` — диспетчер по `?kind=`.
- `apps/web/src/app/listing/[shortId]/page.tsx` — рендер `<PartsBlocks/>`,
  JSON-LD Product для PART/WHEEL.
- `apps/web/src/app/page.tsx` — fetch parts tree + recent parts, рендер
  `<HomePartsSection/>`.
- `apps/web/src/app/users/[id]/page.tsx` — fetch parts-листингов параллельно,
  рендер `<SellerListingsTabs/>`.
- `packages/ui/src/index.ts` — экспорт parts-компонентов.

## Deviations

1. **`Category.attributesSchema` не используется на клиенте.** API endpoint
   `/v1/categories/:slug/schema` нормализует через `CategoryJsonSchema`
   (формат draft-07 JSON Schema), но W11-seed создаёт схемы в формате
   `{ fields: [...] }`. На сервере (W12 createPartDraft) валидация работает
   корректно через прямой Prisma read, но клиенту схема возвращается как
   `{ type: 'object', properties: {} }` (EMPTY_SCHEMA после safeParse).
   Решение для W13: вместо динамической формы по схеме — фиксированные
   поля верхнего уровня (`partCondition` / `partOriginality` / `partNumber`
   / `partBrand`) + расширенный wheel-блок при kind=WHEEL. Серверная
   валидация остаётся источником правды.
   Решение полное (без хардкода в форме клиентом схемы) требует
   `[contract-change]` PR на API: либо новый endpoint, либо включение
   `attributesSchema` в `CategoryDetailDto` без normalize. Out-of-scope
   W13, документирован для будущего.

2. **`ListingListItem` без `kind`-поля.** W12 deviation #6 — mapper не
   расширил ListingListItem с `kind`. На странице продавца это означает,
   что без отдельного запроса по `kind=PART` мы не можем разделить
   листинги. Решение: для табов делаем 2 параллельных fetch
   (`/users/:id/listings` для всех типов + `/v1/listings?authorId&kind=PART`).
   Стоимость: +1 RTT. Для W14-страниц это back-compat; для парсера ленты
   `HomeListingCard` parts-карточки не получают визуального бейджа condition
   (требует `kind` в `ListingListItem`).
   Прометка: `[track-W13] возможный долг W12` — добавить `kind` в
   ListingListItem (additive contract).

3. **Бейдж `partCondition` на `HomeListingCard`/`ListingCard` НЕ
   реализован.** Промпт описывает «маленький бейдж partCondition (нашивка
   слева сверху)», но `ListingListItem` не содержит `partCondition`. Без
   контракт-change невозможно. Документирую в долгах.

4. **Фасетные счётчики в фильтрах не показаны.** Промпт упоминает
   «пиши число рядом из Meili-фасета». API W12 использует Meili-фильтры,
   но не возвращает агрегированные facet-counts в ответе `GET /listings`.
   Это потребует расширения response (`facets: { partCondition: {...} }`).
   Out-of-scope, флагирую как долг.

5. **Header — переключатель «Авто | Запчасти» НЕ добавлен в layout
   header.** Промпт говорит: «Если страница `/search` — над поисковой
   строкой radio Авто|Запчасти». Реализовано над сайдбаром фильтров
   (sticky на десктопе, в шторке на мобиле) — функционально
   эквивалентно, но локация смещена. Глобальный header не трогал, чтобы
   не пересекаться с другими треками.

6. **VIN-поиск возвращает только brand из О1, не имя модели.** Endpoint
   `GET /v1/parts/vehicle-by-vin/:vin` отдаёт `brandId, modelId, generationId`,
   но `source.brand` (имя бренда) уже резолвен. Имя модели/поколения
   подгружается отдельным запросом при рендере dropdown (через
   `catalogApi.models`). На UI показываем «—» в первый момент, потом имя
   подгружается. Минорно.

7. **Хардкод `slug=='parts'` для извлечения корня.** Дерево категорий
   фильтруется на клиенте по `slug === 'parts'`. Если бэкенд переименует
   корневой slug — UI сломается. Защищено fallback `null` (страница
   `/parts` отрисует empty-state).

8. **`SellerListingsTabs` всегда показывает табы при наличии обоих типов**,
   но не учитывает 0-значения в счётчиках. Если `parts.length === 0`,
   табы вообще не рендерятся (single feed). Соответствует промпту.

9. **`PATCH /v1/listings` для PART не поддержан** — W12 deviation #4.
   Edit-flow для запчасти потребует расширения W12. Сейчас форма только
   создаёт.

10. **`assertReadyForSubmission` для PART** — W12 deviation #5. Submit
    запчасти на сервере может потребовать обхода (status DRAFT). Не
    тестировано в e2e — нужно после W12 backfill.

## Cross-cutting долги

### Для W12 (если будет ремонт)

- Включить `attributesSchema` в response `GET /v1/categories/:slug` без
  normalize (либо новый endpoint `/raw-schema`).
- Добавить `kind: ListingKind` в `ListingListItem` (additive — не
  ломает back-compat).
- Расширить `assertReadyForSubmission` под PART (минимальные обязательные
  поля: kind, partCategorySlug, partCondition, ≥1 compatibleVehicle для
  PART).
- Поддержать `PATCH /v1/listings` для parts-полей.
- Добавить `?kind` фильтр в `GET /v1/users/:id/listings` (избежать двойного
  запроса для seller-tabs).

### Для W15 (Parts Mobile)

- Reuse `parts.*` i18n-namespace.
- Reuse `partListingCreateSchema` / `wheelTireSchema` / `normalizePartNumber`
  валидаторы W11.
- Reuse `partsApi.vehicleByVin` контракт W12.
- При появлении `kind` в ListingListItem — refactor `SellerListingsTabs` на
  один запрос.

### Глобальное

- LCP не замерен на демо-страницах. Vitestов нет (форма построена через
  useState без тяжёлой логики). Ручной Lighthouse pass следует прогнать
  после W12 deploy.
- VIN-кэш на бэке не реализован (W12 deviation #3). На production-нагрузке
  3s NHTSA-таймаут может отлететь — учесть при e2e-нагрузке.
