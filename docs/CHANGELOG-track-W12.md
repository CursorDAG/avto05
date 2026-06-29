# CHANGELOG — track W12 (Parts API)

**Дата:** 2026-05-11
**Зависимости:** W11 (Parts Foundation) — миграция `20260511101033_w11_parts_foundation`, validators `partListingCreateSchema`, типы `@avto05/types`.

## Что сделано

### API — расширение `POST /v1/listings`

- `apps/api/src/modules/listings/listings.controller.ts`: контроллер диспетчеризует по `body.kind`. Для `kind=PART|WHEEL` валидация через `partListingCreateSchema` (W11), путь `ListingsService.createPartDraft`. Для `VEHICLE`/отсутствия `kind` — старый `CreateListingRequest` (back-compat).
- `apps/api/src/modules/listings/listings.service.ts`: новый метод `createPartDraft(user, input)`:
  - Резолв `Category` по `partCategorySlug` + проверка префикса `parts/`.
  - Валидация `attributes` через `validatePartAttributesAgainstSchema()` (W11). На ошибке — 422 Problem+JSON с `errors[]` (`path: attributes.<field>`).
  - Резолв `compatibleVehicles[]`: brand существует, model принадлежит brand, generation принадлежит model.
  - Транзакция: `Listing.create` + `ListingPartCompat.createMany` + history record.
  - PostHog event `listing_created` с `kind`, `partCategorySlug`, `partCondition`, `partOriginality`, `compatibleVehiclesCount`.

### API — фильтры `GET /v1/listings`

- `packages/validators/src/search.ts`: `ListingFilters` расширен полями `kind`, `partCategorySlug`, `partCondition`, `partOriginality`, `partNumber` (с нормализацией через `normalizePartNumber()`), `partBrand`, `compatibleBrandId`, `compatibleModelId`. Все optional.
- `apps/api/src/modules/listings/listings.service.ts` `buildPrismaWhere`: точные фильтры + `partCompat: { some: { brandId, modelId } }` для совместимости. Без `kind` — back-compat, все типы.
- `apps/api/src/modules/listings/listings.service.ts` `buildMeiliFilter`: те же фильтры на Meili-стороне с `compatibleBrandIds`/`compatibleModelIds` как array-facets.

### API — `GET /v1/parts/vehicle-by-vin/:vin`

- Новый модуль `apps/api/src/modules/parts/`:
  - `parts.module.ts` — импорт `PrismaModule` + `VinModule`.
  - `parts.controller.ts` — `@Public()` `GET parts/vehicle-by-vin/:vin`.
  - `parts.service.ts` — VinService → `manufacturer.name`/`model`/`year` → каталог Brand/Model/Generation (`yearStart ≤ year ≤ yearEnd`).
- Регистрация в `apps/api/src/app.module.ts`.

### Worker — Meilisearch фасеты

- `apps/worker/src/search/listing-index.ts`: `LISTING_INDEX_SETTINGS.filterableAttributes` дополнен `kind`, `partCategorySlug`, `partCondition`, `partOriginality`, `partBrand`, `partNumber`, `compatibleBrandIds`, `compatibleModelIds`.
- `apps/worker/src/search/listing-document.ts`: интерфейсы и `buildListingDocument()` собирают новые поля; nullable-поля авто (`brandId`, `modelId`, `bodyType`...) корректно типизированы для PART-листингов без авто-полей. Агрегация `compatibleBrandIds`/`compatibleModelIds` из `partCompat[]`.
- `apps/worker/src/processors/search-reindex.processor.ts`: `LISTING_SELECT` расширен `kind`/`partCategorySlug`/`partCondition`/`partOriginality`/`partBrand`/`partNumber` + `partCompat: { select: { brandId, modelId } }`.

### Контракты

- `packages/validators/src/listings.ts`: `ListingDto` дополнен полями `kind` (default `VEHICLE`), `partCondition?`, `partOriginality?`, `partNumber?`, `partBrand?`, `partCategorySlug?`, `compatibleVehicles?` (массив с `{ brandId, modelId, generationId, yearFrom, yearTo }`). Все optional/nullable — back-compat.
- `packages/validators/src/openapi.ts`: убран unused `TrimDto` импорт (W11 cross-cutting долг).

### Mapper

- `apps/api/src/modules/listings/listings.mapper.ts`: `ListingWithPhotos` теперь поддерживает опциональный `partCompat[]`; `mapListingToDto` добавляет scalar-поля запчасти и опционально массив `compatibleVehicles`.
- `findByIdOrShortId` включает `partCompat: true` в Prisma include.

### Документация

- `docs/API.md`: новая секция `[track-W12] Parts API — реализация` с примерами запросов/ответов, валидациями, описанием Meili-фасетов и back-compat-гарантиями.

### Тесты

- `apps/api/src/modules/parts/__tests__/parts.service.spec.ts` — 4 unit-теста `PartsService.vehicleByVin`: happy path (brand+model+generation), 404 на отсутствие brand в каталоге, partial decode (только brand+year), пробрасывание `VIN_INVALID`.
- `apps/api/src/modules/listings/__tests__/listings.parts.spec.ts` — 11 тестов:
  - `createPartDraft`: успешное создание PART, 404 на неизвестную категорию, 404 на не-parts слаг, 422 на required attributes missing, 404 на отсутствие brand, 409 на model не из brand, 409 на city не из region.
  - `listPublic`: kind=PART → where.kind, partCategorySlug+partCondition точные, compatibleBrandId/compatibleModelId → partCompat.some, back-compat без kind.

**Итого:** 15 новых unit-тестов. Полный прогон `pnpm --filter @avto05/api test`: 340/340 зелёные (было 325). `pnpm --filter @avto05/worker test`: 36/36 зелёные.

## Deviations

1. **`compatibleVehicles` min(1) для WHEEL.** W11 `partCompatibilitySchema = z.array(PartCompatibility).min(1)` применяется и к `kind=WHEEL`, хотя `PARTS-PLAN.md` §4.1 и тех. задание W12 разрешают 0 (универсальная шина). Поведение W11-контракта в W12 не нарушено — фактически `WHEEL` тоже требует ≥1 запись compat. Чтобы поменять — нужен `[contract-change]` в W11. Не блокирует MVP: на форме шин в W13 пользователь обязан указать хотя бы один совместимый авто (либо «универсальный» псевдо-бренд через каталог). Эскалация по согласованию с продуктом — после ревью.

2. **`partBrand` фильтр в Meili — exact match, а не `contains`.** Prisma-путь делает `contains insensitive`, Meili — точное совпадение по фасету (нельзя сделать частичное совпадение через `filter=`). Подавляющее большинство запросов идут через Meili (есть `q`); для редкого «brand=brem» без `q` сработает Prisma fallback. Для полноценного частичного совпадения по фасету нужен отдельный searchable-attribute, что увеличит indexing-cost — отложено.

3. **VIN-кэш не добавлен.** Задание упоминало переиспользование «существующего VIN-кэша» из трека O1. Проверка кода: O1 (модуль `vin`) не имеет отдельного кэша — он использует in-memory WMI-словарь и 3-секундный таймаут к NHTSA. Этого достаточно для V12 MVP (latency ≤300мс на cache-hit WMI, ≤3.3с на miss). Отдельный Redis-кэш `vin → vehicle` — задача для O2/W17, если будет рост нагрузки.

4. **`partListingCreateSchema` не обновляется на `PATCH`.** `UpdateListingRequest` остаётся прежним (поля из `ListingCore`). Редактирование части запчасти (например, изменение `partNumber` после публикации) сейчас не поддерживается через PATCH. Это out-of-scope W12 (`POST` + `GET` — DoD). Добавим в W13 если потребуется UX или в отдельный мини-трек.

5. **`assertReadyForSubmission` для PART-листингов.** Метод требует `brandId/modelId/year/mileage/bodyType/fuelType/transmission/drive/condition/color/photos`. Для PART-листингов эти поля null, поэтому переход `DRAFT → SUBMITTED` для запчастей сейчас будет валиться. **Эту функцию W12 НЕ исправил** — это часть W13/W14 (форма подачи + модерация запчастей определят свой набор обязательных полей). Зафиксировано как cross-cutting долг.

6. **`ListingListItem` для запчастей.** Тип не дополнен полями `kind`/`partCondition` — листинговый ответ для PART-листингов отдаёт `brandName: ''`, `year/mileage/bodyType/fuelType/transmission` как fallback (см. mapper, `!`-операторы). Это технически сейчас может вернуть `null` через `!` — но в практике PART-листинги ещё не публиковались (нет form в W13), поэтому отсутствуют в выдаче PUBLISHED. После W13 нужно добавить альтернативный list-item DTO для PART (или сделать поля nullable). Зафиксировано как cross-cutting долг.

## Cross-cutting долги

### W13 (Web UI)

- Форма `/listing/new?kind=part` использует `partListingCreateSchema`, VIN-prefill через `GET /v1/parts/vehicle-by-vin/:vin`.
- `/search?kind=PART` — фасетный фильтр + `compatibleBrandId/Id`.
- На detail-странице — рендер `compatibleVehicles[]` chip-ами.
- `assertReadyForSubmission` нужно расширить для PART (см. Deviation #5).
- `ListingListItem` для PART (см. Deviation #6) — либо отдельный response-тип, либо nullable.

### W14 (Dealers)

- `DealerProfile.type` уже в БД (W11), API/админка — за W14.

### Глобальное

- VIN-кэш Redis (Deviation #3) — рассмотреть для O2 или после нагрузочного тестирования.
- PATCH для PART (Deviation #4) — добавить при необходимости.
- WHEEL без compat (Deviation #1) — escalate по контракту W11.

## Файлы

### Новые

- `apps/api/src/modules/parts/parts.controller.ts`
- `apps/api/src/modules/parts/parts.service.ts`
- `apps/api/src/modules/parts/parts.module.ts`
- `apps/api/src/modules/parts/__tests__/parts.service.spec.ts`
- `apps/api/src/modules/listings/__tests__/listings.parts.spec.ts`
- `docs/CHANGELOG-track-W12.md` (этот файл)

### Изменённые

- `apps/api/src/modules/listings/listings.controller.ts`
- `apps/api/src/modules/listings/listings.service.ts`
- `apps/api/src/modules/listings/listings.mapper.ts`
- `apps/api/src/app.module.ts`
- `apps/worker/src/search/listing-index.ts`
- `apps/worker/src/search/listing-document.ts`
- `apps/worker/src/processors/search-reindex.processor.ts`
- `packages/validators/src/search.ts`
- `packages/validators/src/listings.ts`
- `packages/validators/src/openapi.ts`
- `docs/API.md`
