# CHANGELOG-track-W11.md — Parts Foundation

**Трек:** W11 — Parts Foundation
**Дата:** 2026-05-11
**Статус:** done
**Контракт:** `[contract-change]` (аддитивный, обратно совместимо для авто-объявлений)

## Что добавлено

### Prisma schema (`packages/db/prisma/schema.prisma`)

- Enums: `ListingKind` (VEHICLE | PART | WHEEL | PART_REQUEST), `PartCondition` (NEW | USED | REFURBISHED | FOR_REPAIR), `PartOriginality` (OEM | ORIGINAL | AFTERMARKET | UNKNOWN), `DealerType` (DEALERSHIP | DISMANTLING | PARTS_SHOP | SERVICE_STATION).
- Поля на `Listing`: `kind` (default VEHICLE), `partCondition`, `partOriginality`, `partNumber`, `partBrand`, `partCategorySlug` — все nullable кроме `kind`.
- Связь `Listing.partCompat: ListingPartCompat[]` + обратные связи на `Brand`, `Model`, `Generation`.
- Индексы на `Listing`: `(kind, status, publishedAt)`, `(partNumber)`, `(kind, partCategorySlug, status)`.
- Поле `DealerProfile.type: DealerType @default(DEALERSHIP)` + индекс `(type, status)`.
- Новая модель `ListingPartCompat` (id, listingId, brandId, modelId?, generationId?, yearFrom?, yearTo?, createdAt) с FK на Listing/Brand/Model/Generation и индексами `(brandId, modelId)`, `(listingId)`.

### Миграция

`packages/db/prisma/migrations/20260511101033_w11_parts_foundation/migration.sql` — применена локально, `prisma generate` отрабатывает (типы клиента обновлены).

### Seed

`packages/db/prisma/seed/parts-categories.ts` — идемпотентный upsert по `slug`. Дерево: 1 корень (`parts`) + 16 категорий первого уровня + ~28 второго уровня = 45 записей. `attributesSchema` для базовых категорий (condition, originality, partNumber, partBrand) и расширенная для `parts/wheels-tires/*` (diameter, width, profile, loadIndex, speedIndex, season, pcd, offset). Зарегистрирован в `prisma/seed/dev.ts`. Проверено: повторный `pnpm --filter @avto05/db seed:dev` идемпотентен.

### Types (`packages/types/src/index.ts`)

Экспорт зеркал enums: `ListingKind`, `PartCondition`, `PartOriginality`, `DealerType`, `WheelTireSeason`. Типы `PartCompatibility`, `PartAttributes`, `WheelTireAttributes`, `PartListingCreateDto`, `PartAttributeField`, `PartAttributesCategorySchema`, утилитный `ListingWithPartFields`.

### Validators (`packages/validators/src/parts.ts` + `enums.ts`)

- Zod-enums: `ListingKind`, `PartCondition`, `PartOriginality`, `DealerType`, `WheelTireSeason`.
- `PartCompatibility` — Zod-объект с `yearFrom ≤ yearTo` рефайном.
- `partCompatibilitySchema` — массив, `min(1).max(200)`.
- `partListingCreateSchema` — extends `CreateListingRequest`, дискриминирует `kind ∈ {PART, WHEEL}`, требует `partCategorySlug` (regex `parts/<segment>(/<segment>)*`), `partCondition`, `compatibleVehicles`. Для `PART` — superRefine на непустой массив совместимости.
- `wheelTireSchema` — диаметр 10..24, ширина 100..355, профиль 25..85, season enum, опциональные loadIndex / speedIndex / pcd / offset.
- `partNumberSchema` + `normalizePartNumber()` — uppercase, удаление пробелов/дефисов, проверка `^[A-Z0-9]{1,40}$`.
- `validatePartAttributesAgainstSchema(attributes, categorySchema)` — discriminated union `{ ok: true, data } | { ok: false, errors }`. Поддерживает типы `enum`/`string`/`number`/`boolean`, registry для `PartCondition`/`PartOriginality`/`WheelTireSeason`.
- Все схемы зарегистрированы в `openapi` namespace через существующий `extendZodWithOpenApi(z)` из `common.ts`.

### Тесты

`packages/db/scripts/__tests__/parts-validators.spec.ts` — 23 теста (5 файлов / 50 тестов в пакете db, все зелёные):

- `normalizePartNumber` (2)
- `partNumberSchema` (3)
- `partCompatibilitySchema` (3)
- `partListingCreateSchema` (6 — валидный кейс, kind=VEHICLE, отрицательная цена, пустой compat, malformed slug, нормализация partNumber)
- `wheelTireSchema` (3)
- `validatePartAttributesAgainstSchema` (6 — валид, missing required, неверный enum, превышение maxLength, выход за min/max, malformed schema)

### Документация

- `docs/DATABASE.md` — секция «[track-W11] Parts foundation» (enums, поля Listing/DealerProfile, ListingPartCompat, категории `parts/*`, ссылка на миграцию).
- `docs/API.md` — секция «[track-W11] Parts foundation — контракты (реализация в W12)»: новые поля `Listing`, `POST /v1/listings` дискриминатор `kind`, GET-фильтры, контракт `PartCompatibility`, ссылка на VIN endpoint и V2 заявки.

## Не покрыто (out of scope для W11)

- Endpoint-handlers `apps/api` (модуль `PartsService`/`PartsController`) — трек **W12**.
- UI формы подачи / поиска / категории `parts/*` — трек **W13**.
- Dealer type CRUD и страница `/dismantlers` — трек **W14**.
- Mobile-реализация — трек **W15**.
- `PART_REQUEST` (заявки на покупку) — V2, трек W16.
- Каталог OEM (Exist/Autodoc/Laximo) — отложено (см. `PARTS-PLAN.md` §7).

## Известные особенности / deviations

- **`prisma generate` финальный rename DLL не отрабатывает** на Windows из-за работающих node-процессов (dev-серверов apps/api, apps/web), удерживающих `query_engine-windows.dll.node`. Сами `index.d.ts` / `index.js` Prisma-клиента успешно перегенерированы (новые enums и `ListingPartCompat` присутствуют в типах). DLL пересоздавать не пришлось — runtime бинарь не менялся между minor-версиями. **Действие для оператора:** при следующем перезапуске dev-серверов рекомендуется один раз вручную запустить `pnpm --filter @avto05/db generate` для удаления `*.tmp*` файлов.
- **Pre-existing typecheck error** в `packages/validators/src/openapi.ts:77` (`'TrimDto' is declared but its value is never read`) — существовал до W11 (mtime файла 2026-05-06, мои правки начались 2026-05-11). НЕ исправлено в рамках W11, чтобы не выходить за scope. Рекомендуется отдельным мини-PR, либо включить в трек W12.
- **Тесты валидаторов** размещены в `packages/db/scripts/__tests__/` (где уже сконфигурирован vitest), а не в `packages/validators/__tests__/`. Причина: validators пакет не имеет vitest в devDependencies, и `pnpm install` нового зависимого пакета запрещён политикой оркестратора. Импорт идёт по относительному пути `../../../validators/src/parts.js`. Альтернатива (добавить vitest в validators) — на усмотрение W12/инфра-трека.

## Cross-cutting долги для W12 / W13 / W14 / W15

- **W12 (Parts API):**
  - Реализовать `PartsService` + расширение `ListingsService` (валидация через `partListingCreateSchema`, запись в `ListingPartCompat`).
  - Расширить Meilisearch-схему: добавить фасеты `kind`, `partCategorySlug`, `partCondition`, `partOriginality`, `compatibleBrandIds[]`, `compatibleModelIds[]` (агрегация из `ListingPartCompat` в `listing.reindex` worker).
  - Реализовать `GET /v1/parts/vehicle-by-vin/:vin` (использует декодер O1).
  - Учесть pre-existing typecheck error в `openapi.ts:77` (можно починить заодно).
- **W13 (Parts Web UI):**
  - i18n-namespace `parts.*` в `messages/ru.json` (ключей нет, нужны новые).
  - Использовать готовый `validatePartAttributesAgainstSchema` для динамической валидации формы.
  - VIN-поиск в шаге 2 формы — переиспользовать О1 контракт.
- **W14 (Dealer Type):**
  - Поле `DealerProfile.type` уже доступно. Нужны только UI/API: миграция данных не требуется (default `DEALERSHIP` сохраняет текущее поведение).
- **W15 (Mobile):**
  - Использовать `@avto05/types` экспорты W11 (`PartListingCreateDto`, `PartCompatibility`, `WheelTireAttributes`).
- **Общее:**
  - Лимит «не больше 50 активных запчастей на пользователя» (из `PARTS-PLAN.md` §8) — ESCALATE-флаг, не реализуется в W11. Нужно решение пользователя по тарифам/антифроду.
  - `ListingPartCompat` имеет FK с `onDelete: Restrict` на Brand: при удалении брэнда из каталога потребуется чистить compat-записи (документировать в админке).

## Файлы

### Новые

- `packages/db/prisma/migrations/20260511101033_w11_parts_foundation/migration.sql`
- `packages/db/prisma/seed/parts-categories.ts`
- `packages/validators/src/parts.ts`
- `packages/db/scripts/__tests__/parts-validators.spec.ts`
- `docs/CHANGELOG-track-W11.md`

### Изменённые

- `packages/db/prisma/schema.prisma`
- `packages/db/prisma/seed/dev.ts` (импорт + вызов `seedPartsCategories`)
- `packages/validators/src/enums.ts` (добавлены 5 enums)
- `packages/validators/src/index.ts` (re-export `parts.js`)
- `packages/types/src/index.ts` (W11 секция)
- `docs/DATABASE.md` (секция W11 в конце)
- `docs/API.md` (секция W11 в конце)
