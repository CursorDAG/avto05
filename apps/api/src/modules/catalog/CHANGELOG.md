# CHANGELOG — Track B (Catalog & Geo)

## Unreleased

### PR-3 — B2 (regions/cities CSV + 16 миллионников)

**Added**

- `packages/db/data/regions.csv` — 23 субъекта РФ. Колонки: `iso,name,source_url`.
  - 7 регионов СКФО (Дагестан, Чечня, Ингушетия, КБР, КЧР, Северная Осетия, Ставропольский край).
  - 16 регионов под города-миллионники (Москва RU-MOW, СПб RU-SPE, Новосибирская RU-NVS, Свердловская RU-SVE, Татарстан RU-TA, Нижегородская RU-NIZ, Челябинская RU-CHE, Самарская RU-SAM, Башкортостан RU-BA, Ростовская RU-ROS, Краснодарский RU-KDA, Омская RU-OMS, Воронежская RU-VOR, Пермский RU-PER, Волгоградская RU-VGG, Красноярский RU-KYA).
- `packages/db/data/cities.csv` — 32 города. Колонки: `region_iso,name,lat,lng,population,popular,source_url`.
  - 16 СКФО (расширенный список: Махачкала, Каспийск, Дербент, Хасавюрт, Буйнакск, Кизляр, Избербаш, Грозный, Магас, Назрань, Нальчик, Черкесск, Владикавказ, Ставрополь, Пятигорск, Кисловодск).
  - 16 миллионников РФ с координатами и численностью населения.
- `validate-catalog.ts`:
  - `RegionRow` / `CityRow` интерфейсы.
  - Валидация `iso` по регексу `^RU-[A-Z]{2,3}$`, уникальность iso, обязательность `name` и `source_url`.
  - Валидация координат: lat ∈ [-90, 90], lng ∈ [-180, 180]; обе обязательны (нужны треку D).
  - `population` — опционально, но если задано — целое ≥ 0.
  - Уникальность `(region_iso, name)` для городов.
- `import-catalog.ts` — идемпотентный upsert регионов (by `iso`) и городов (by `(regionId, name)` через `findFirst + create/update`).
- `seed/dev.ts` — удалён inline-список `REGIONS`. Теперь регионы/города заливаются через `importCatalog`. Демо-листинги привязываются к городам по имени через `prisma.city.findFirst`.
- Тесты:
  - `validate-catalog.spec.ts` — +6 кейсов (invalid iso, duplicate iso, unknown region_iso, missing coords, lat out-of-range, duplicate city).
  - `import-catalog.spec.ts` — мок расширен на `region` + `city`, проверка идемпотентности regions/cities.

**Notes**

- **Выбор Region.iso = ISO-3166-2:RU** (не ОКАТО / ОКТМО). Обоснование в `data/SOURCES.md`: международный стандарт, уже зашит в `schema.prisma:Region.iso @unique`, ОКАТО формально устарел с 2014 (Росстат перешёл на ОКТМО). Решение зафиксировано — без `[contract-change]` PR не меняем.
- Координаты — десятичные градусы; источник Wikipedia (поле `coordinates` в infobox статьи города).
- Население — оценки 2023 (Росстат / Wikipedia).
- `popular=true` — для всех 16 миллионников и для крупных городов СКФО (Махачкала, Грозный, Нальчик, Владикавказ, Ставрополь...). Используется треком F (web) для блока «Популярные города» на главной.

**Breaking**

- Нет. Старая логика inline-`REGIONS` в `seed/dev.ts` удалена; данные те же + добавлены 16 миллионников.

**Migration**

```bash
pnpm --filter @avto05/db validate:catalog   # OK — 23 regions, 32 cities
pnpm --filter @avto05/db import:catalog     # idempotent
pnpm --filter @avto05/db seed:dev           # полный seed (через importCatalog)
```

### PR-2 — B1 (CSV-датасеты + idempotent import)

**Added**

- `packages/db/data/`:
  - `brands.csv` — 50 брендов (RU, JP, KR, DE, CZ, SE, GB, IT, FR, US, CN). Колонки: `slug,name_ru,name_en,country,source_url`.
  - `models.csv` — 428 моделей. Колонки: `brand_slug,slug,name,body_types_csv,year_start,year_end,source_url`. Все priority-модели из `ru-market-priority.txt` присутствуют.
  - `generations.csv` — 231 поколение для топ-моделей. Колонки: `brand_slug,model_slug,name,year_start,year_end,is_current,source_url`.
  - `ru-market-priority.txt` — whitelist 44 моделей, обязательных к включению (фокус на ТОП-продажах в Дагестане / СКФО за 2018-2025). Sanity-check падает при отсутствии любой строки.
  - `SOURCES.md` — лицензия (CC-BY-SA 4.0), правила колонок, slug-конвенции.
- `packages/db/scripts/`:
  - `csv.ts` — RFC 4180 парсер без зависимостей.
  - `slug.ts` — транслитерация рус→lat + `isValidSlug` (`^[a-z0-9]+(?:-[a-z0-9]+)*$`).
  - `validate-catalog.ts` — sanity-check: формат и уникальность slug, FK-целостность, `body_types` из enum, диапазоны `year_start/year_end ∈ [1930, current+1]`, `is_current=true ⇒ year_end пуст`, валидность `source_url`, наличие всех priority-моделей.
  - `import-catalog.ts` — идемпотентный upsert в Postgres через Prisma. Brand by `slug`, Model by `(brandId, slug)`, Generation через `findFirst + create/update` на пару `(modelId, name)`. Перед импортом гонит `validate()`; fail-fast при ошибках.
  - `__tests__/` — vitest, 21 тест: парсер, slugify, валидатор, идемпотентность импорта (повторный прогон = no-op).
- `packages/db/prisma/seed/dev.ts` — теперь вызывает `importCatalog(prisma)` вместо встроенного списка `BRANDS`. Регионы СКФО, демо-юзеры и демо-листинги — без изменений.
- `packages/db/package.json` — скрипты `validate:catalog`, `import:catalog`, `test`; devDep `vitest`.

**Notes**

- Источник — Wikipedia (CC-BY-SA 4.0). Атрибуция через колонку `source_url` на каждой строке. Никаких галлюцинированных данных: запись попадает в CSV только при наличии верифицируемой Wikipedia-ссылки.
- Импорт идемпотентен: повторный прогон не создаёт дубликатов, обновляет `name`, `bodyTypes`, `popular`, `sortOrder` для брендов и моделей; для поколений — `yearStart/yearEnd`.
- Отдельный `seed/dev.ts` остаётся для регионов/городов/листингов: данные каталога едут из CSV через `importCatalog`, инфраструктурные сущности — inline в seed.

**Breaking**

- Нет. Старая seed-логика для брендов/моделей удалена, но публичных API не затрагивает.

**Migration**

```bash
pnpm --filter @avto05/db validate:catalog   # sanity-check
pnpm --filter @avto05/db import:catalog     # одиночный импорт без сидинга
pnpm --filter @avto05/db seed:dev           # полный seed (включая importCatalog)
```

### PR-1 — B3 + B5 (read-only)

**Added**

- `apps/api/src/modules/catalog/`:
  - `CatalogModule` с двумя контроллерами — `CatalogController` (`/v1/catalog/*`) и `SearchSuggestController` (`/v1/search/suggest`).
  - `CatalogService` — все 6 чтений каталога + автокомплит (`BRAND | MODEL | CITY`) через `pg_trgm` similarity.
  - `CatalogCache` — обёртка над общим Redis-клиентом (`@Global RedisModule`), TTL 1 ч на каталог / 5 мин на suggest, no-op при недоступности Redis.
  - HTTP-уровень: `Cache-Control: public, max-age=3600, stale-while-revalidate=86400` + weak `ETag` (sha1 от тела) + `304` на `If-None-Match`.
- `packages/db/prisma/migrations/0002_pg_trgm/` — `CREATE EXTENSION pg_trgm`, GIN-индексы `gin_trgm_ops` на `Brand.name`, `Model.name`, `City.name`, плюс B-tree на `Brand.name` и `Model.name`.
- `packages/db/prisma/schema.prisma` — `previewFeatures = ["postgresqlExtensions"]`, `extensions = [pg_trgm]`, объявление индексов `@@index([name(ops: raw("gin_trgm_ops"))], type: Gin, map: "...")` для синхронизации с миграцией.
- Юнит-тесты `apps/api/src/modules/catalog/__tests__/catalog.service.spec.ts` (5 тестов, vitest).

**Notes**

- Эндпоинты публичные (`@Public()`), глобальный `JwtAuthGuard` для них пропускает запрос.
- Tag-invalidation **не** реализован — каталог редактируется только админом (трек B4 / E), pattern-инвалидация будет добавлена вместе с write-эндпоинтами.
- `/search/suggest` — это автокомплит по справочникам, **не** поиск по объявлениям. Поиск листингов в треке D использует Meilisearch.

**Breaking**

- Нет.

**Migration**

```bash
pnpm --filter @avto05/db migrate:dev
```

Поднимает `0002_pg_trgm`. Требуется PostgreSQL с правом `CREATE EXTENSION pg_trgm` (стандартный contrib-модуль, есть в дефолтных образах postgres:16).

### Планируется

- **[contract-change]** — Zod-схемы для `/admin/catalog/*`, `/admin/regions`, `/admin/cities` в `packages/validators/src/admin.ts` + регистрация в `openapi.ts`. Реализация (B4) откладывается до согласования с треком E.
