# `apps/api/src/modules/catalog` — Catalog & Geo (Track B)

Read-only справочники марок/моделей/поколений, регионов/городов и категорий, плюс автокомплит по справочникам.

## Эндпоинты

| Метод | Путь                                 | Описание                                                           |
| ----- | ------------------------------------ | ------------------------------------------------------------------ |
| GET   | `/v1/catalog/brands`                 | Все бренды, отсортированы `popular desc, sortOrder asc, name asc`. |
| GET   | `/v1/catalog/brands/:id/models`      | Модели бренда.                                                     |
| GET   | `/v1/catalog/models/:id/generations` | Поколения модели.                                                  |
| GET   | `/v1/catalog/regions`                | Все регионы.                                                       |
| GET   | `/v1/catalog/regions/:id/cities`     | Города региона (`popular desc, name asc`).                         |
| GET   | `/v1/catalog/categories`             | Активные категории объявлений.                                     |
| GET   | `/v1/search/suggest?q=&types[]=`     | Автокомплит по `BRAND \| MODEL \| CITY`.                           |

Все эндпоинты помечены `@Public()` — каталог доступен анонимам.

## Контракт

Источник правды — `@avto05/validators`:

- `BrandsResponse`, `ModelsResponse`, `GenerationsResponse`, `RegionsResponse`, `CitiesResponse`, `CategoriesResponse`, `SuggestQuery`, `SuggestResponse` (`packages/validators/src/catalog.ts`).

Контракт зарегистрирован в `packages/validators/src/openapi.ts` (раздел `Catalog` и `Search`). Изменения схемы — отдельным PR с пометкой `[contract-change]`.

## Кеширование

**Redis (TTL):**

- `catalog:brands:v1` — 1 ч
- `catalog:brands:<brandId>:models:v1` — 1 ч
- `catalog:models:<modelId>:generations:v1` — 1 ч
- `catalog:regions:v1` — 1 ч
- `catalog:regions:<regionId>:cities:v1` — 1 ч
- `catalog:categories:v1` — 1 ч
- `catalog:suggest:v1:<types>:<q>` — 5 мин

Без `REDIS_URL` или при недоступности Redis кеш-слой работает в no-op режиме (`get` → `null`, `set` → noop), запрос идёт напрямую в Postgres.

**Инвалидация** — pattern-сброс по `catalog:*` (SCAN + UNLINK в `CatalogCache.delByPattern`). Вызывается из админского CRUD каталога (`CatalogService.invalidateCatalog()`) после создания/правки/удаления бренда, модели, поколения или комплектации; там же сбрасывается in-memory снапшот `/search/suggest`. Гео-кеши (`catalog:regions:*`, `catalog:cities:*`) не затрагиваются — у гео-админки свой трек.

## HTTP-кеширование

- `Cache-Control: public, max-age=3600, stale-while-revalidate=86400` для каталога.
- `Cache-Control: public, max-age=60, stale-while-revalidate=300` для `/search/suggest`.
- `ETag: W/"<sha1-base64url>"` от тела ответа. На `If-None-Match` совпадение возвращается `304 Not Modified`.

CDN/Nginx может кэшировать каталог 1 час, в фоне обновляя 24 ч.

## `/search/suggest` — реализация

- Postgres `pg_trgm` extension + GIN-индексы `gin_trgm_ops` на `Brand.name`, `Model.name`, `City.name`.
- Запрос: `WHERE name ILIKE '%q%' ORDER BY similarity(name, q) DESC, ...`.
- Параллельные запросы по типам (`BRAND`, `MODEL`, `CITY`), сортировка результатов по `localeCompare('ru')`, обрезка до 10 элементов.

**`/search/suggest` живёт в `CatalogModule`, а не в отдельном `SearchModule`.** Это автокомплит по справочникам, не поиск по объявлениям. Поиск листингов (трек D) использует Meilisearch и другой контракт. Не путать namespace'ы.

## Зависимости

- `PrismaService` — DB (через `@Global` PrismaModule).
- `REDIS` (ioredis) — кеш (через `@Global` RedisModule).
- `Public` decorator — обход глобального JwtAuthGuard.

## Тесты

`__tests__/catalog.service.spec.ts` — unit (vitest):

- `listBrands`: hit DB при miss, не ходит в DB при hit.
- `listModels`: 404 если бренд отсутствует.
- `suggest`: пустой `q` не дёргает БД; ETag детерминирован.

```bash
pnpm --filter @avto05/api exec vitest run src/modules/catalog
```

E2E через Fastify-инжект — TODO PR-2/PR-3 (требует поднятого Postgres + seed).

## Что осталось в треке B

- **PR-2 (B1):** расширение seed до ~50 брендов / ~400 моделей / поколения для топ-50 через `packages/db/data/*.csv` + `packages/db/scripts/import-catalog.ts`.
- **PR-3 (B2):** добавление 16 городов-миллионников РФ (Москва, СПб, Новосибирск, Екатеринбург, Казань, и т.д.) + соответствующих регионов.
- **B4 (отложен):** админ-CRUD `/admin/catalog/*`, `/admin/regions`, `/admin/cities`. Контракт-stubs зафиксируем отдельным `[contract-change]` PR в `packages/validators/src/admin.ts`, реализация — после согласования с треком E.
