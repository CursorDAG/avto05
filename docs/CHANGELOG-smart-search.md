# CHANGELOG — умный поиск, фото в сиде, фиксы типов

Дата: 2026-10-21

## 1. Исправлены 4 ошибки typecheck (`pnpm --filter @avto05/web typecheck`)

| Файл | Было | Стало |
|---|---|---|
| `apps/web/src/app/listing/new/_NewListingClient.tsx` | `params.get(...)` без проверки на `null` | `params?.get(...)`, `params?.toString() ?? ""` |
| `apps/web/src/app/search/page.tsx` | `filters.regionIso`, `region.nameRu` | `filters.regionId`, поиск по `r.id`, `region.name` |
| `apps/web/src/components/listing/CityCombobox.tsx` | `useState<CityDto[]>` под `CityPopularDto` | структурный `CityOption` (id/name/regionId + опциональный type) |
| `apps/web/src/app/search/_components/SearchFilters.tsx` | колбэк типизирован `CityDto` | `CityOption` |

`pnpm --filter @avto05/web typecheck` — 0 ошибок.

## 2. Фото в сиде

- Сгенерированы 8 иллюстраций `apps/web/public/seed/*.jpg` (1200×900, по типу
  кузова и цвету объявления) — работают офлайн, без внешних CDN.
- `packages/db/prisma/seed/dev.ts`: у `DemoListing` появилось поле `image`,
  фото создаётся идемпотентно (если объявление уже есть — досоздаётся только фото).
- `packages/db/prisma/scripts/attach-seed-photos.ts` — догнать существующую БД
  без полного re-seed.

Проверено: `GET /v1/listings` возвращает `cover.url = /seed/<file>.jpg`,
карточки и `/search` рендерят фото.

## 3. Умный поиск (см. `docs/SMART-SEARCH.md`)

### Общий слой
- `packages/validators/src/search-text.ts`: `normalizeSearchText`,
  `transliterateRu`, `reverseTransliterate`, `searchKey`, `searchVariants`,
  `buildSearchText`, `toSearchQuery`, `SEARCH_SLANG`, `buildSearchSynonyms`.

### Индексация
- `apps/worker/src/search/listing-document.ts`: поле `searchText` (оригинал +
  латиница + кириллица).
- `apps/worker/src/search/listing-index.ts`: `searchText` первым в
  `searchableAttributes`; `synonyms` из `buildSearchSynonyms()`.

### API
- `meili-search.service.ts`: запрос нормализуется (`toSearchQuery`).
- `listings.service.ts`: Prisma-fallback ищет по `title`, `description`,
  `brandName`, `modelName` в двух вариантах записи.
- `catalog.service.ts`: `suggest` переписан на снапшот каталога + ранжирование
  (`catalog/suggest.ts`: Левенштейн, границы слов, квоты по типам, сленг).

### Web
- `components/search/SearchSuggest.tsx` — строка поиска с подсказками
  (debounce, клавиатура, ARIA, группировка, «Искать «…»»).
- `SearchBar` и `HomeSearch` используют этот компонент.
- i18n: `search.suggest.*`, `home.hero.queryPlaceholder`.

### Тесты
- `apps/api/src/modules/catalog/__tests__/suggest.spec.ts` — 15 тестов.
- Обновлены `catalog.service.spec.ts` и `listings.list-public.spec.ts` под
  новое поведение.


## 4. Почему «приора» показывала LADA Niva и Vesta

**Причина (не «вся лента», как я предположил сначала):** клик по подсказке
модели вёл на `/search?q=LADA (ВАЗ) Priora`. Meilisearch не требует совпадения
всех слов — он отбрасывает несовпавшее и ранжирует остаток. Проверено напрямую:

```
q="приора"              -> 0 hits
q="LADA (ВАЗ) Priora"   -> 2 hits (score 0.667): LADA Niva, LADA Vesta
q="lada"                -> 2 hits (score 0.997)
```

То есть «priora» просто выпало из запроса, а совпадение осталось по «lada ваз».
Выглядело как релевантная выдача LADA, хотя модели Priora на сайте нет
(в БД 8 объявлений, из них 2 LADA, Priora — 0).

**Исправлено:**

1. `SuggestItem` расширен опциональными `brandId` / `modelId` / `regionId`
   (аддитивно, контракт не ломается).
2. Клик по подсказке теперь ставит **фильтр**, а не текст:
   модель → `?brandId=&modelId=&q=<название>`, город → `?cityId=&regionId=`.
   `q` остаётся только для показа названия в пустом состоянии.
3. Фильтр по `modelId` даёт честный 0 → включается пустое состояние:
   ««LADA (ВАЗ) Priora» — на сайте пока нет ни одного объявления»
   и блок «Возможно, вам понравится» (другие объявления LADA).
4. Кеш подсказок переведён на `catalog:suggest:v3:*` — старые ответы без
   `brandId/modelId` больше не отдаются (из Redis удалено 5 ключей v2).
5. Блок рекомендаций визуально отделён (рамка + фон), чтобы не читался как
   обычная выдача.

**Проверено:**

| Сценарий | Результат |
|---|---|
| подсказка «LADA (ВАЗ) Priora» | 0 объявлений + «на сайте пока нет» + LADA в рекомендациях |
| подсказка марки LADA | 2 объявления (Niva, Vesta) |
| свободный текст «веста» | 1 объявление (LADA Vesta) |
| свободный текст «приора» | 0 + рекомендации LADA |

## 5. Про «изменения не применились»

`ServiceWorkerRegister` регистрирует SW **только** при `NODE_ENV=production`,
поэтому в `pnpm dev` новый SW не появляется. Но если в браузере остался SW от
прошлого прод-запуска, он продолжает отдавать `/_next/static/*` по стратегии
cache-first — то есть старые JS-чанки. Проверить и сбросить:

```js
navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister()));
caches.keys().then(ks => ks.forEach(k => caches.delete(k)));
```

затем hard reload (Ctrl+Shift+R).
## 6. Каскадный поиск с гео-приоритетом

- Новый эндпоинт `GET /v1/listings/smart?q=…` (`SmartSearchService`).
- Разбор намерений: год / модель / марка / город / остаточный текст,
  сравнение в трёх формах (оригинал, латиница, обратная кириллица).
- Ступени ослабления: EXACT → OTHER_YEAR → OTHER_MODEL → OTHER_CITY →
  OTHER_BRAND → TEXT_ONLY. Первая непустая и отдаётся.
- Сортировка по расстоянию от запрошенного города на каждой ступени.
- Веб: страница `/search?q=…` использует каскад, показывает баннер
  «показаны другие LADA» и т.п.
- Тесты: `smart-search.spec.ts` (9 тестов), всего в API 393.

## 7. Логотипы марок: настоящие эмблемы, один размер, цвет по наведению

Проблема: набор логотипов смешивал PNG 240×180, иконки 24×24, wordmark 130×20,
градиентную звезду и **заглушки «красный кружок с текстом»** (haval.svg,
chery.svg и ещё 16 марок). Плитка растягивала логотип на всю ширину
(`h-8 w-full object-contain`), поэтому wordmark и эмблема занимали разную
площадь. Haval — марка с объявлениями — показывал заглушку.

Что сделано:

- **Скачаны настоящие логотипы** с Wikimedia Commons. Источник — свойство
  Wikidata `P154` («logo image») у сущности марки, с проверкой описания
  (`automobile`/`manufacturer`), иначе поиск отдаёт «Haval — шведский рэпэр»
  или «Atari Jaguar». Ничего не нарисовано вручную: самодельные SVG удалены.
- **Нормализованы** (sharp): обрезка прозрачных полей, вписывание в квадрат
  256×256 с полем 10 %, прозрачный фон. 33 файла в `public/brand-logos/norm/`.
- **`BrandLogo`**: настоящий PNG в состоянии покоя — `grayscale opacity-70`,
  при наведении `grayscale-0 opacity-100` (оригинальный цвет). Фиксированный
  размер `h-8 w-8`, `object-contain` — одинаковая площадь у всех марок.
- **Плитки** (`ThemedHomeBrandTile`, `HomeBrandTile`) больше не растягивают
  картинку; под логотипом — название марки.
- Если логотипа нет — **не рисуем ничего** (только название). Придуманных
  эмблем и монограмм больше нет.

Проверено на главной: 10 марок (LADA, Changan, Toyota, Geely, Lexus, Hyundai,
Kia, BMW, Mercedes-Benz, Audi) — все файлы отдаются 200, заглушек в разметке нет.
Превью: `docs/assets/brands-default.png` и `docs/assets/brands-hover.png`.

Что осталось: у Citroen и Subaru исходники превысили лимит пикселей sharp,
у Porsche/Chevrolet не нашлось файла по точному имени — эти марки пока без
логотипа (показывается только название). Land Rover и Moskvich исключены:
первый отдаёт корпоративный «JLR», второй — старый рукописный шильдик.
## Проверки

| Команда | Результат |
|---|---|
| `pnpm --filter @avto05/web typecheck` | ok |
| `pnpm --filter @avto05/api typecheck` | ok |
| `pnpm --filter @avto05/worker typecheck` | ok |
| `pnpm --filter @avto05/api test` | 384 passed |
| `pnpm --filter @avto05/worker test` | 36 passed |
| `eslint` по изменённым файлам web | 0 проблем |

## Известное

- `pnpm --filter @avto05/web lint` падает на 25 предупреждениях в файлах
  незавершённой темы (`components/theme/*`, `contexts/ThemeContext.tsx`) и в
  отладочных страницах `simple-test/`, `theme-test/`, `pages/test-old-router.tsx`.
  К этой задаче отношения не имеет; ошибок (error) в них нет.
- Морфология («весте», «весту») и опечатки в кириллице на уровне Meili —
  следующий шаг, см. `docs/SMART-SEARCH.md` § «Ограничения».
