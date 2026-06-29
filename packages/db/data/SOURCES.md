# `packages/db/data/` — источники датасетов каталога

## Лицензия

**Источник данных:** Wikipedia (`ru.wikipedia.org` и `en.wikipedia.org`).
**Лицензия:** **CC BY-SA 4.0** (Creative Commons Attribution-ShareAlike 4.0 International).

Ссылки на конкретные статьи Wikipedia, использованные для каждой строки CSV, указаны в колонке `source_url`. Это и есть атрибуция, требуемая лицензией CC BY-SA для повторного использования.

При публичной выдаче каталога (например, на страницах `/catalog/...`) **обязательна** видимая отметка «Данные о моделях частично взяты из Wikipedia, лицензия CC BY-SA 4.0» с обратной ссылкой на статьи. Это техдолг трека F (web), оформляется в footer или на странице «О сайте» — отдельная задача.

## Что в этой папке

| Файл                       | Назначение                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------- |
| `brands.csv`               | Список брендов с акцентом на РФ-рынок (~50 записей).                                        |
| `models.csv`               | Список моделей: ~400 записей, ru-market priority + растущие (китайские) бренды.             |
| `generations.csv`          | Поколения для топ-50 моделей по продажам в РФ за 2010–2025.                                 |
| `regions.csv`              | Субъекты РФ: 7 СКФО + 16 для городов-миллионников. ISO-3166-2 как primary key.              |
| `cities.csv`               | Города: СКФО (включая малые) + 16 миллионников РФ. Координаты обязательны для гео-поиска.   |
| `ru-market-priority.txt`   | Whitelist моделей, которые **обязаны** присутствовать в `models.csv` (sanity-check падает). |
| `SOURCES.md`               | Этот файл.                                                                                  |

## Как ревьюить

1. **Случайная проверка `source_url`.** Берёте 5–10 строк из каждого CSV, открываете URL, сверяете годы / тип кузова. Если расхождение — issue, фикс в отдельном PR.
2. **Sanity-check:** `pnpm --filter @avto05/db validate:catalog`. Проверяет slug-уникальность, FK, диапазоны лет, обязательность priority-моделей.
3. **Если данных нет на источнике** — строку **удалить**, а не «заполнять из головы». Лучше меньше моделей, чем выдуманные годы.

## Структура CSV

### `brands.csv`

```
slug,name_ru,name_en,country,source_url
```

- `slug` — URL-friendly, `[a-z0-9](-[a-z0-9])*`. Используется в URL-ах вида `/catalog/<slug>`.
- `name_ru` / `name_en` — отображаемое имя на русском / английском (для будущего i18n).
- `country` — ISO-3166-1 alpha-2 страны производителя (RU, JP, KR, DE, CN, US...).
- `source_url` — Wikipedia-страница бренда.

### `models.csv`

```
brand_slug,slug,name,body_types_csv,year_start,year_end,source_url
```

- `brand_slug` — FK на `brands.csv:slug`.
- `slug` — уникален в пределах бренда. Регистрируется в URL `/catalog/<brand>/<slug>`.
- `name` — отображаемое имя (без префикса бренда: «Camry», не «Toyota Camry»).
- `body_types_csv` — pipe-separated (`SEDAN|WAGON`). Допустимы значения из enum `BodyType` (см. `prisma/schema.prisma`).
- `year_start` — первый год выпуска модели.
- `year_end` — последний год; пусто = всё ещё в производстве.
- `source_url` — Wikipedia-страница модели (например `https://en.wikipedia.org/wiki/Toyota_Camry`).

### `generations.csv`

```
brand_slug,model_slug,name,year_start,year_end,is_current,source_url
```

- `brand_slug` + `model_slug` — FK на `models.csv` (composite).
- `name` — название поколения как пишут на Wikipedia: «XV70», «Mk6 (B7)», «第三代» НЕ. Используем латиницу.
- `year_start` / `year_end` — годы. `is_current=true` ⇒ `year_end` пустой.
- `is_current` — `true` / `false`.
- `source_url` — Wikipedia-страница модели (раздел generation в infobox или подзаголовке).

> **Замечание про `MIN_YEAR`.** Валидатор использует нижнюю планку **1930** (а не 1950, как было в первой ревизии PR-2). Причина: в датасете присутствуют модели с непрерывным производством с 30-х/40-х: Ford F-150 (1948→), Chevrolet Suburban (1935→). Если хотите ужесточить — это исторические факты, не «выбросы» данных, поэтому планка опущена однажды и обоснованно.

### `regions.csv`

```
iso,name,source_url
```

- `iso` — код ISO-3166-2:RU (например `RU-MOW`, `RU-DA`, `RU-KDA`). Primary key. Регулярка валидатора: `^RU-[A-Z]{2,3}$`.
- `name` — официальное русское название субъекта.
- `source_url` — Wikipedia-страница субъекта.

> Выбор формата кода: ISO-3166-2 вместо ОКАТО — стандарт IETF, единственный источник истины (`en.wikipedia.org/wiki/ISO_3166-2:RU`), уже используется в существующих `Region.iso` Prisma-моделях. ОКАТО устарел (Росстат перешёл на ОКТМО в 2014), и менять primary key позже было бы дороже.

### `cities.csv`

```
region_iso,name,lat,lng,population,popular,source_url
```

- `region_iso` — FK на `regions.csv:iso`.
- `name` — русское имя города. Уникален в пределах региона.
- `lat` / `lng` — географические координаты (десятичные градусы). **Обязательны** — нужны треку D для гео-поиска по радиусу. Диапазоны валидируются: lat ∈ [-90, 90], lng ∈ [-180, 180].
- `population` — численность населения (опционально, целое ≥ 0).
- `popular` — `true` / `false`. Флаг для показа на главной / в фильтрах «топ городов».
- `source_url` — Wikipedia-страница города.

## Slug-конвенции

- Русские названия транслитерируются по таблице в `scripts/slug.ts`: «Лада» → `lada`, «УАЗ» → `uaz`, «ГАЗ» → `gaz`.
- Цифры в названии разделяются дефисом: «Tiggo 7 Pro» → `tiggo-7-pro`, «3-series» → `3-series`.
- Дефис заменяет любой не-`[a-z0-9]` символ; двойные дефисы и крайние схлопываются.

## Как добавить новую модель

1. Найдите Wikipedia-страницу модели.
2. Выпишите: имя, годы, типы кузова, поколения.
3. Добавьте строку в `models.csv` (и при необходимости в `generations.csv`).
4. Если бренда нет — сначала добавьте в `brands.csv`.
5. `pnpm --filter @avto05/db validate:catalog` — должно быть OK.
6. Коммит с сообщением `feat(db): add <Brand> <Model>` + обновите `CHANGELOG`.

## Что **запрещено** коммитить в эту папку

- Любые скрипты скрейпа (Selenium / Playwright / curl-loops по сторонним API).
- Дампы из проприетарных источников: Auto.ru, Avito, autodoc, drom, etc.
- Данные с лицензиями not-derivable от CC0/MIT/Apache/CC-BY/CC-BY-SA.

Если возникает сомнение — **не коммитьте**, эскалируйте в `[contract-change]` PR с обсуждением источника.
