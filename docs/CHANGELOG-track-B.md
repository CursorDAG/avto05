# CHANGELOG — Трек B (Catalog & Geo)

Все заметные изменения в треке B. Формат: Keep a Changelog. Семантические маркеры подзадач — B1..B5 из `docs/ROADMAP.md`.

## [Unreleased]

### Сводка

| PR    | Подзадача    | Содержание                                                            |
| ----- | ------------ | --------------------------------------------------------------------- |
| PR-1  | B3 + B5      | Read-only `/v1/catalog/*` + автокомплит `/v1/search/suggest` (pg_trgm). |
| PR-2  | B1           | CSV-датасеты brands/models/generations + idempotent import.            |
| PR-3  | B2           | regions/cities CSV (СКФО + 16 миллионников) + расширение import.       |
| PR-4  | B4 (stub)    | `[contract-change]` — Zod-схемы и 501-стабы admin-CRUD каталога/гео.   |

---

### PR-1 — B3 + B5 (read-only API + автокомплит)

**Добавлено**

- `apps/api/src/modules/catalog/`:
  - `CatalogModule`, `CatalogController` (`/v1/catalog/*`), `SearchSuggestController` (`/v1/search/suggest`).
  - `CatalogService` — 6 чтений каталога (brands, models, generations, regions, cities, categories) + `suggest` через `pg_trgm` similarity на `BRAND | MODEL | CITY`.
  - `CatalogCache` — обёртка над общим Redis-клиентом (`@Global RedisModule`), TTL 1 ч на каталог / 5 мин на suggest, no-op при недоступности Redis.
  - HTTP-уровень: `Cache-Control: public, max-age=3600, stale-while-revalidate=86400` + weak `ETag` (sha1 от тела) + `304` на `If-None-Match`.
- `packages/db/prisma/migrations/0002_pg_trgm/` — `CREATE EXTENSION pg_trgm`, GIN-индексы `gin_trgm_ops` на `Brand.name`, `Model.name`, `City.name`, плюс B-tree на `Brand.name` и `Model.name`.
- `packages/db/prisma/schema.prisma` — `previewFeatures = ["postgresqlExtensions"]`, `extensions = [pg_trgm]`, объявление индексов `@@index([name(ops: raw("gin_trgm_ops"))], type: Gin, map: "...")`.
- Юнит-тесты `apps/api/src/modules/catalog/__tests__/catalog.service.spec.ts` (5 кейсов: cache hit/miss, NotFound, empty suggest, deterministic ETag).

**Notes**

- Эндпоинты публичные (`@Public()`); глобальный `JwtAuthGuard` пропускает.
- Tag-invalidation **не** реализован — каталог редактируется только админом (трек E), pattern-инвалидация будет добавлена вместе с write-эндпоинтами.
- `/search/suggest` — это автокомплит по справочникам, **не** поиск по объявлениям. Поиск листингов в треке D использует Meilisearch — другой namespace.

---

### PR-2 — B1 (CSV-датасеты + idempotent import)

**Добавлено**

- `packages/db/data/`:
  - `brands.csv` — 50 брендов (RU 5, JP 10, KR 3, DE 6, CZ 1, SE 1, GB 3, IT 4, FR 3, US 5, CN 9). Колонки: `slug,name_ru,name_en,country,source_url`.
  - `models.csv` — 428 моделей. Колонки: `brand_slug,slug,name,body_types_csv,year_start,year_end,source_url`. Все 44 строки `ru-market-priority.txt` присутствуют.
  - `generations.csv` — 231 поколение для топ-моделей. Колонки: `brand_slug,model_slug,name,year_start,year_end,is_current,source_url`.
  - `ru-market-priority.txt` — whitelist 44 моделей (фокус на ТОП-продажах в Дагестане / СКФО за 2018-2025). Sanity-check падает при отсутствии любой строки.
  - `SOURCES.md` — лицензия (CC-BY-SA 4.0), правила колонок, slug-конвенции, обоснование `MIN_YEAR=1930`.
- `packages/db/scripts/`:
  - `csv.ts` — RFC 4180 парсер без зависимостей.
  - `slug.ts` — транслитерация рус→lat + `isValidSlug` (`^[a-z0-9]+(?:-[a-z0-9]+)*$`).
  - `validate-catalog.ts` — sanity-check: формат и уникальность slug, FK-целостность, `body_types` из enum, диапазоны `year_start/year_end ∈ [1930, current+1]`, `is_current=true ⇒ year_end пуст`, валидность `source_url`, наличие всех priority-моделей.
  - `import-catalog.ts` — идемпотентный upsert через Prisma. Brand by `slug`, Model by `(brandId, slug)`, Generation через `findFirst + create/update` по `(modelId, name)`. Перед импортом — `validate()`; fail-fast при ошибках.
  - `__tests__/` — 21 vitest-тест: парсер, slugify, валидатор, идемпотентность импорта (повторный прогон = no-op).
- `packages/db/package.json` — скрипты `validate:catalog`, `import:catalog`, `test`; devDep `vitest`.

**Изменено**

- `packages/db/prisma/seed/dev.ts` — встроенный список `BRANDS` удалён, бренды/модели/поколения едут из CSV через `importCatalog(prisma)`.

**Notes**

- Источник — Wikipedia (CC-BY-SA 4.0). Атрибуция через `source_url` на каждой строке. Никаких галлюцинированных данных — запись попадает в CSV только при наличии верифицируемой ссылки.
- `MIN_YEAR=1930` (а не 1950, как в первой ревизии): обоснование в `SOURCES.md`. В датасете присутствуют модели с непрерывным производством с 30-х/40-х (Ford F-150 1948→, Chevrolet Suburban 1935→).

---

### PR-3 — B2 (regions/cities CSV: СКФО + 16 миллионников)

**Добавлено**

- `packages/db/data/regions.csv` — 23 субъекта РФ. Колонки: `iso,name,source_url`.
  - 7 регионов СКФО: Дагестан (RU-DA), Чечня (RU-CE), Ингушетия (RU-IN), КБР (RU-KB), КЧР (RU-KC), Северная Осетия (RU-SE), Ставропольский край (RU-STA).
  - 16 регионов под города-миллионники: Москва RU-MOW, СПб RU-SPE, Новосибирская RU-NVS, Свердловская RU-SVE, Татарстан RU-TA, Нижегородская RU-NIZ, Челябинская RU-CHE, Самарская RU-SAM, Башкортостан RU-BA, Ростовская RU-ROS, Краснодарский RU-KDA, Омская RU-OMS, Воронежская RU-VOR, Пермский RU-PER, Волгоградская RU-VGG, Красноярский RU-KYA.
- `packages/db/data/cities.csv` — 32 города. Колонки: `region_iso,name,lat,lng,population,popular,source_url`.
  - 16 городов СКФО (Махачкала, Каспийск, Дербент, Хасавюрт, Буйнакск, Кизляр, Избербаш, Грозный, Магас, Назрань, Нальчик, Черкесск, Владикавказ, Ставрополь, Пятигорск, Кисловодск).
  - 16 миллионников РФ с координатами и численностью населения (источник: Росстат / Wikipedia infobox).
- `validate-catalog.ts` (расширение):
  - `RegionRow` / `CityRow` интерфейсы.
  - Валидация `iso` по регексу `^RU-[A-Z]{2,3}$`, уникальность iso, обязательность `name` и `source_url`.
  - Валидация координат: lat ∈ [-90, 90], lng ∈ [-180, 180]; обе обязательны (нужны треку D для гео-поиска по радиусу).
  - `population` — опционально, но если задано — целое ≥ 0.
  - Уникальность `(region_iso, name)` для городов.
- `import-catalog.ts` (расширение) — идемпотентный upsert регионов (by `iso`) и городов (by `(regionId, name)` через `findFirst + create/update`).

**Изменено**

- `packages/db/prisma/seed/dev.ts` — inline-список `REGIONS` удалён. Регионы/города заливаются через `importCatalog`. Демо-листинги привязываются к городам через `prisma.city.findFirst`.
- Тесты: +6 кейсов в `validate-catalog.spec.ts` (invalid iso, duplicate iso, unknown region_iso, missing coords, lat out-of-range, duplicate city); мок Prisma в `import-catalog.spec.ts` расширен на `region` + `city` с проверкой идемпотентности.

**Notes**

- **Выбор `Region.iso = ISO-3166-2:RU`** (не ОКАТО/ОКТМО). Обоснование в `data/SOURCES.md`: международный стандарт, уже зашит в `schema.prisma:Region.iso @unique`, ОКАТО формально устарел с 2014 (Росстат перешёл на ОКТМО). Решение зафиксировано — без `[contract-change]` PR не меняем.
- Координаты — десятичные градусы из infobox статьи города на Wikipedia.
- `popular=true` — для всех 16 миллионников и для крупных городов СКФО (Махачкала, Грозный, Нальчик, Владикавказ, Ставрополь...). Используется треком F (web) для блока «Популярные города».

---

### PR-4 — B4 (`[contract-change]` admin-CRUD стабы)

**Добавлено**

- `packages/validators/src/admin.ts` (расширение) — Zod-схемы admin-CRUD каталога/гео:
  - `CreateBrandRequest` / `UpdateBrandRequest` (slug, nameRu, nameEn, country, sourceUrl?).
  - `CreateModelRequest` / `UpdateModelRequest` (brandSlug, slug, name, bodyTypes[], yearStart, yearEnd?, sourceUrl?).
  - `CreateGenerationRequest` / `UpdateGenerationRequest` (brandSlug, modelSlug, name, yearStart, yearEnd?, isCurrent, sourceUrl?).
  - `CreateRegionRequest` / `UpdateRegionRequest` (isoCode, nameRu, nameEn, federalDistrict?, sourceUrl?).
  - `CreateCityRequest` / `UpdateCityRequest` (regionIso, slug, nameRu, lat, lng, population?, sourceUrl?).
  - `RegionIsoParam` — path-param для `/admin/regions/{isoCode}`.
- `packages/validators/src/openapi.ts` — 15 routes с `auth: true` (bearerAuth). Теги `admin-catalog` и `admin-geo`.
- `packages/types/src/index.ts` — экспорт типов `CreateBrandDto`, `UpdateBrandDto`, ..., `CreateCityDto`, `UpdateCityDto` через `z.infer`.
- `apps/api/src/common/auth/`:
  - `roles.decorator.ts` — `@Roles(...UserRole[])` через `SetMetadata(ROLES_KEY)`.
  - `roles.guard.ts` — `RolesGuard` (читает Reflector, бросает RFC 7807 `ForbiddenException` при отсутствии прав). **Помечен временным** — трек E может заменить на свою production-реализацию (с audit-log, scope-проверками).
- `apps/api/src/modules/admin/`:
  - `not-implemented.ts` — общий хелпер бросает `HttpException(501)` с problem+JSON `urn:avto05:not-implemented`.
  - `admin-catalog.controller.ts` — 9 эндпоинтов (POST/PATCH/DELETE × brands/models/generations) под `@UseGuards(AuthGuard('jwt'), RolesGuard)` + `@Roles('MODERATOR', 'ADMIN', 'SUPERADMIN')`.
  - `admin-geo.controller.ts` — 6 эндпоинтов (POST/PATCH/DELETE × regions/cities) с теми же guards. `regions` идентифицируются по `:isoCode` (RU-XX), `cities` — по `:id`.
  - `admin.module.ts` — регистрирует оба контроллера.
- `apps/api/src/app.module.ts` — `AdminModule` подключён.
- Тесты:
  - `apps/api/src/common/auth/__tests__/roles.guard.spec.ts` — 6 кейсов (no metadata, empty array, allowed role, forbidden role, missing user, ROLES_KEY constant).
  - `apps/api/src/modules/admin/__tests__/not-implemented.spec.ts` — проверка 501 + problem+JSON shape.

**Эндпоинты (все возвращают 501 до реализации в треке E)**

```
POST   /admin/catalog/brands
PATCH  /admin/catalog/brands/:id
DELETE /admin/catalog/brands/:id
POST   /admin/catalog/models
PATCH  /admin/catalog/models/:id
DELETE /admin/catalog/models/:id
POST   /admin/catalog/generations
PATCH  /admin/catalog/generations/:id
DELETE /admin/catalog/generations/:id
POST   /admin/regions
PATCH  /admin/regions/:isoCode
DELETE /admin/regions/:isoCode
POST   /admin/cities
PATCH  /admin/cities/:id
DELETE /admin/cities/:id
```

**Notes**

- Контракты схем минимальны (только то, что описано в задании). Дополнительные поля (logoUrl, sortOrder и т.п.) — в треке E через `[contract-change]`.
- `RolesGuard` создан в треке B на момент PR-4 (в проекте отсутствовал). Если трек E реализует свой production-RolesGuard — заменить импорты в `admin-catalog.controller.ts` / `admin-geo.controller.ts` и удалить `roles.guard.ts` / `roles.decorator.ts` из `common/auth/`.
- `docs/API.md:174-175` уже описывает `/admin/catalog/*` и `/admin/regions`, `/admin/cities` обобщённо («GET/POST/PATCH/DELETE») — наш набор POST/PATCH/DELETE укладывается; GET оставлен треку E. Дополнительный `[contract-change]` на docs не требуется.

---

## DoD трека B (по `docs/ROADMAP.md`)

- ✅ **B1** — Импорт справочников: 50 брендов / 428 моделей / 231 поколение из CSV; идемпотентный `import-catalog.ts`.
- ✅ **B2** — Импорт регионов/городов: 7 СКФО + 16 миллионников РФ; 32 города с координатами.
- ✅ **B3** — Read-эндпоинты `/v1/catalog/*` (brands, models, generations, regions, cities, categories) с Redis-кешем + ETag/304.
- ✅ **B4** — Admin-CRUD контракт зафиксирован: Zod-схемы в `@avto05/validators`, типы в `@avto05/types`, OpenAPI описание, 501-стабы в `apps/api`. Реализация — трек E.
- ✅ **B5** — Автокомплит `/v1/search/suggest` через `pg_trgm` (BRAND | MODEL | CITY) с ранжированием по similarity.

## Состояние проверок (B-зона)

| Проверка                                                                         | Статус |
| -------------------------------------------------------------------------------- | ------ |
| `pnpm --filter @avto05/api typecheck`                                            | ✅ PASS |
| `pnpm --filter @avto05/db typecheck`                                             | ✅ PASS |
| `pnpm --filter @avto05/validators typecheck`                                     | ✅ PASS |
| `pnpm --filter @avto05/types typecheck`                                          | ✅ PASS |
| `pnpm --filter @avto05/api test` — 48 тестов (9 файлов)                          | ✅ PASS |
| `pnpm --filter @avto05/db test` — 27 тестов (4 файла)                            | ✅ PASS |
| `pnpm --filter @avto05/db validate:catalog`                                      | ✅ OK   |
| `eslint apps/api/src/modules/{catalog,admin} src/common/auth --max-warnings=0`   | ✅ exit 0 |

Импортов из чужих треков (A — auth, C — listings) нет; репо-целиком `pnpm lint` падает на pre-existing import/order warnings в `auth/` и `listings/` — это треки A и C, лечится их `eslint --fix` перед мерджем.

## Файлы трека B

```
apps/api/src/common/auth/
  roles.decorator.ts                  # B4 (новый, временный)
  roles.guard.ts                      # B4 (новый, временный)
  __tests__/roles.guard.spec.ts       # B4

apps/api/src/modules/admin/
  admin.module.ts                     # B4
  admin-catalog.controller.ts         # B4 (9 stub endpoints)
  admin-geo.controller.ts             # B4 (6 stub endpoints)
  not-implemented.ts                  # B4
  __tests__/not-implemented.spec.ts   # B4

apps/api/src/modules/catalog/
  catalog.module.ts                   # B3
  catalog.controller.ts               # B3 + B5
  catalog.service.ts                  # B3 + B5
  catalog.cache.ts                    # B3
  CHANGELOG.md
  README.md
  __tests__/catalog.service.spec.ts   # B3 + B5

apps/api/src/app.module.ts            # подключение AdminModule + CatalogModule

packages/db/data/
  brands.csv                          # B1 (50)
  models.csv                          # B1 (428)
  generations.csv                     # B1 (231)
  regions.csv                         # B2 (23)
  cities.csv                          # B2 (32)
  ru-market-priority.txt              # B1 (44)
  SOURCES.md                          # B1, расширен в B2

packages/db/scripts/
  csv.ts                              # B1
  slug.ts                             # B1
  validate-catalog.ts                 # B1, расширен в B2
  import-catalog.ts                   # B1, расширен в B2
  __tests__/csv.spec.ts               # B1
  __tests__/slug.spec.ts              # B1
  __tests__/validate-catalog.spec.ts  # B1 + B2 (14 тестов)
  __tests__/import-catalog.spec.ts    # B1 + B2 (3 теста)

packages/db/prisma/
  schema.prisma                       # B3 (pg_trgm + индексы)
  migrations/0002_pg_trgm/            # B3
  seed/dev.ts                         # B1 + B2 (вызывает importCatalog)

packages/validators/src/
  admin.ts                            # B4 (расширен 10 схемами)
  openapi.ts                          # B4 (15 новых routes)

packages/types/src/index.ts           # B4 (10 новых z.infer типов)
```

## Что **не** делал в треке B (по договорённости)

- Реализацию admin-CRUD (бизнес-логика, audit-log, scope-проверки) — это трек E (фаза 1).
- Поиск по листингам с фасетами / Meilisearch — трек D.
- UI каталога / гео-фильтры на фронте — трек F.
- Mobile (iOS/Android) — out of scope фазы 1.
