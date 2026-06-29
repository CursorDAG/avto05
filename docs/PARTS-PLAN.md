# PARTS-PLAN.md — Модуль автозапчастей на Avto05.ru

**Автор:** архитектор (сессия 2026-05-11, автономно)
**Статус:** utverždeno architektorом, нарезано на треки W11–W15.
**Размер:** крупный эпик, 5 последовательно-параллельных треков + 1 foundation.

---

## 1. Зачем

Avto05 — доска авто. Владельцы машин регулярно **продают** снятые б/у детали (запаски, шины, бамперы после DTP, двигатели с разбора), **покупают** новые (расходники, оригинал/аналог). Это второй по частоте запрос после «купить машину» в региональных объявлениях. В Дагестане особенно силён рынок разборок (авторазборы на трассе Махачкала–Хасавюрт).

Бизнес-цель: удержать пользователя внутри экосистемы, не отдавать трафик Avito/Drom/Авторазбор.

## 2. Продуктовое решение (MVP → V2)

### MVP (W11–W13)

- Новая корневая категория `parts` с подкатегориями (дерево). Объявления живут в существующей `Listing` модели (переиспользуем поля `price`, `description`, `photos`, `authorId`, `regionId`, `cityId`, `status`, `promotionType` — весь уже готовый поиск/модерация/фото/чат работают из коробки).
- **Динамические атрибуты** через существующий `Category.attributesSchema` (JSON) — не надо добавлять новых колонок в `Listing`. Валидация атрибутов — Zod-схемы, сгенерённые из JSON.
- **Совместимость с авто** — массив `compatibleVehicles[] = { brandId, modelId?, generationId?, yearFrom?, yearTo? }`. Хранится в `ListingPartCompat` (отдельная таблица, N:M).
- **Состояние** — enum: `NEW | USED | REFURBISHED | FOR_REPAIR`.
- **Оригинальность** — enum: `OEM | ORIGINAL | AFTERMARKET | UNKNOWN`.
- **Артикул/OEM-номер** — опциональное поле `partNumber` (строка, нормализованная: uppercase, без пробелов/дефисов). Индекс для поиска по точному совпадению.
- **VIN-поиск** — опциональный. Юзер вводит VIN → декодим через трек O1 (уже есть) → предзаполняем `compatibleVehicles`. Если не декодится — ручной ввод марки/модели.
- **Разборка (dismantle)** — тип продавца-флаг: `User.isDismantler` или через существующий `isDealer` + тип дилерства `DEALERSHIP | DISMANTLING`. Используем `DealerProfile.type` (новый enum).
- Маркетплейсный UX — поиск по категории + совместимости + региону + цене + состоянию + оригинальности + бренду запчасти.
- Форма подачи с контекстными шагами: **«Что продаю»** → **«От какой машины»** → **«Состояние/фото»** → **«Цена/описание»**.

### V2 (W14–W15)

- **Запросы на покупку** — новый тип `ListingKind.PART_REQUEST` (юзер описывает что ищет, продавцы откликаются). Новая модель `PartRequest`.
- **Доставка/самовывоз** — поле `deliveryOptions` в листинге, чек-лист на форме.
- **Рубрикатор шин/дисков** — спец-форма (диаметр/ширина/профиль/индекс, PCD, вылет) — глубокие атрибуты, пусть получают отдельный шаблон.
- **Магазины/разборки как профиль** — витрина магазина (страница «Все запчасти этого продавца»), копирует существующий SellerPage из W9.

---

## 3. Архитектура данных

### 3.1. Изменения схемы (`[contract-change]`)

Все изменения аддитивные — старые поля/модели не ломаем.

```prisma
// NEW enum
enum ListingKind {
  VEHICLE    // существующие авто — default для legacy
  PART       // запчасть / аксессуар
  WHEEL      // шины/диски — отдельный kind т.к. спец-атрибуты
  PART_REQUEST // V2
}

enum PartCondition {
  NEW
  USED
  REFURBISHED
  FOR_REPAIR
}

enum PartOriginality {
  OEM
  ORIGINAL
  AFTERMARKET
  UNKNOWN
}

enum DealerType {
  DEALERSHIP       // автосалон (существующие)
  DISMANTLING      // авторазборка
  PARTS_SHOP       // магазин запчастей
  SERVICE_STATION  // СТО (V2, не трогаем сейчас)
}

// Listing — добавить поля (все nullable для back-compat)
model Listing {
  // ... existing
  kind              ListingKind       @default(VEHICLE)
  partCondition     PartCondition?
  partOriginality   PartOriginality?
  partNumber        String?           // нормализованный OEM/артикул
  partBrand         String?           // бренд запчасти (Bosch, Brembo) — отдельно от brandId авто
  partCategorySlug  String?           // дублирует путь в Category для быстрых фильтров без JOIN

  partCompat        ListingPartCompat[]

  @@index([kind, status, publishedAt])
  @@index([partNumber])
  @@index([kind, partCategorySlug, status])
}

// NEW — совместимость запчасти с авто
model ListingPartCompat {
  id           String  @id @default(cuid(2))
  listingId    String
  brandId      String
  modelId      String?
  generationId String?
  yearFrom     Int?
  yearTo       Int?
  createdAt    DateTime @default(now())

  listing    Listing    @relation(fields: [listingId], references: [id], onDelete: Cascade)
  brand      Brand      @relation(fields: [brandId], references: [id], onDelete: Restrict)
  model      Model?     @relation(fields: [modelId], references: [id], onDelete: SetNull)
  generation Generation? @relation(fields: [generationId], references: [id], onDelete: SetNull)

  @@index([brandId, modelId])
  @@index([listingId])
}

// DealerProfile — добавить поле
model DealerProfile {
  // ... existing
  type DealerType @default(DEALERSHIP)
}
```

### 3.2. Категории (seed)

Корневой slug `parts`. Дерево (первый уровень):

- `parts/engine` — двигатель и компоненты
- `parts/transmission` — КПП, сцепление, карданы
- `parts/suspension` — подвеска, амортизаторы, пружины
- `parts/brakes` — тормозная система
- `parts/body` — кузовные (бамперы, двери, капоты, крылья)
- `parts/electrical` — электрика (стартеры, генераторы, АКБ, датчики)
- `parts/interior` — салон (сиденья, руль, панели)
- `parts/lighting` — фары, оптика
- `parts/exhaust` — выхлоп
- `parts/cooling` — радиаторы, помпы
- `parts/fuel` — топливная (насосы, форсунки, баки)
- `parts/filters-fluids` — фильтры и жидкости (расходники)
- `parts/wheels-tires` — колёса и шины (пойдёт kind=WHEEL)
- `parts/accessories` — аксессуары (багажники, коврики, чехлы)
- `parts/tools` — инструмент, оборудование
- `parts/other` — прочее

Каждая категория → 1–2 уровня детей (например `parts/engine/turbo`, `parts/engine/heads`).

`attributesSchema` — JSON с определениями полей (тип, label, required, enum-values). Пример:

```json
{
  "fields": [
    { "name": "condition", "type": "enum", "label": "Состояние", "required": true, "enum": "PartCondition" },
    { "name": "originality", "type": "enum", "label": "Оригинальность", "required": false, "enum": "PartOriginality" },
    { "name": "partNumber", "type": "string", "label": "Артикул / OEM-номер", "required": false, "maxLength": 40 },
    { "name": "partBrand", "type": "string", "label": "Производитель", "required": false }
  ]
}
```

Для `parts/wheels-tires` — расширенная схема (`diameter`, `width`, `profile`, `loadIndex`, `speedIndex`, `season`, `pcd`, `offset`).

### 3.3. Поиск / индекс

Meilisearch: новый индекс `listings_parts` (или расширить `listings` с фасетом `kind`). Рекомендую **один индекс** с фасетами `kind`, `partCategorySlug`, `partCondition`, `partOriginality`, `compatibleBrandIds`, `compatibleModelIds` — чтобы межкатегорийный поиск работал.

Синк: worker `listing.reindex` пишет все поля запчасти + `compatibleBrandIds: string[]` агрегированный из `ListingPartCompat`.

---

## 4. API (дельта)

Контракт расширяет существующий `/v1/listings`, не ломает старый.

### 4.1. Подача объявления

`POST /v1/listings` — поле `kind` в теле.

- `kind=VEHICLE` (default) — как сейчас.
- `kind=PART|WHEEL` — дополнительные поля:
  - `partCategorySlug: string` (обязательно)
  - `partCondition: PartCondition` (обязательно)
  - `partOriginality?: PartOriginality`
  - `partNumber?: string`
  - `partBrand?: string`
  - `compatibleVehicles: Array<{ brandId, modelId?, generationId?, yearFrom?, yearTo? }>` (1+ для PART, необяз для WHEEL если универсальная)
  - `attributes?: Record<string, any>` — валидируется по `Category.attributesSchema`

### 4.2. Фильтры в поиске

`GET /v1/listings?kind=PART&partCategorySlug=parts/brakes&compatibleBrandId=X&compatibleModelId=Y&partCondition=USED&partOriginality=OEM&partNumber=...`

### 4.3. Подбор по VIN

`GET /v1/parts/vehicle-by-vin/:vin` → возвращает `{ brandId, modelId, generationId, year }` — используем декодер O1.

### 4.4. Заявки на покупку (V2)

`POST /v1/part-requests`, `GET /v1/part-requests?...`, `POST /v1/part-requests/:id/offers`.

---

## 5. UI / Frontend

### 5.1. Изменения существующих экранов

- **Главная** — новая секция «Запчасти и разборки» под популярными марками (горизонтальный скролл категорий + топ-5 свежих объявлений-запчастей).
- **Хедер** — в поисковой строке фильтр-переключатель `Авто | Запчасти` (radio, сохраняется в URL `?kind=`).
- **Форма подачи** — роутинг: первый шаг выбор типа `Авто / Запчасть / Шины и диски`. Форма `/listing/new` принимает `?kind=part`.
- **Детальная объявления** — условный блок «Подходит к авто» (список compatible vehicles с chip-ами), блок «Артикул», «Состояние», «Производитель запчасти».
- **Страница продавца** — таб `Авто (N)` / `Запчасти (M)` если оба.

### 5.2. Новые экраны

- `/parts` — витрина каталога запчастей (всё дерево категорий как tiles).
- `/parts/[slug]` — категория (уже работает через `/search?kind=PART&partCategorySlug=...`, редирект).
- `/parts/search?...` — фасетный поиск (или переиспользовать `/search` с `kind=PART`, рекомендую второе).
- `/dismantlers` (V2) — каталог разборок по регионам.

### 5.3. Дизайн-токены

Никаких новых токенов не надо — всё из существующего `DESIGN_SYSTEM.md`. Для ярлыка категорий запчастей — лёгкая сине-серая подкладка (чтобы визуально отличаться от красных авто-акцентов).

---

## 6. Треки (распределение работы)

Каждый трек = один агент. Работают **последовательно** для W11 (schema-foundation), потом **параллельно** W12/W13, потом W14/W15.

### W11 — Parts Foundation (foundation, sequential, критично)

**Границы:** `packages/db` (Prisma schema + migration + seed категорий), `packages/types` (ListingKind, PartCondition, PartOriginality, DealerType), `packages/validators` (Zod-схемы запчасти).

**DoD:**
- `[contract-change]` Prisma migration добавляет `ListingKind`, `PartCondition`, `PartOriginality`, `DealerType`, `ListingPartCompat`, новые поля на `Listing` и `DealerProfile`.
- Seed-скрипт заполняет дерево `parts/*` (~40 категорий c `attributesSchema`).
- Unit-тесты на Zod-схемы (валид/инвалид кейсы).
- Обновлён `docs/DATABASE.md` и `docs/API.md` (только описания, не реализация).

### W12 — Parts API (depends on W11)

**Границы:** `apps/api` — модуль `ListingsModule` расширить (новый subservice `PartsService` + DTO-дельты), модуль `CategoriesModule`, `PartsController` (новый — для VIN-подбора). Meilisearch схема-расширение в `SearchService`.

**DoD:**
- `POST /v1/listings` принимает `kind=PART|WHEEL` + новые поля (валидация через Zod).
- `GET /v1/listings?kind=PART&...` фильтры работают (включая `compatibleBrandId`/`compatibleModelId`).
- Meili индекс пересобирается через `pnpm db:seed` или команду `reindex`.
- e2e-тесты (Supertest) CRUD + поиск запчасти.
- OpenAPI-доки обновлены (автогенерация работает).

### W13 — Parts Web UI (depends on W12, параллель с W14)

**Границы:** `apps/web` — форма подачи, детальная, поиск, главная, хедер-переключатель.

**DoD:**
- Роутинг `/listing/new?kind=part` → многошаговая форма (шаг 1 категория, шаг 2 совместимость, шаг 3 атрибуты, шаг 4 фото/описание/цена).
- VIN-поиск в шаге 2 (ввод VIN → auto-fill brand/model/year, кнопка «очистить и ввести вручную»).
- `/search?kind=PART` — фасетный поиск с новыми фильтрами (категория, состояние, оригинальность, артикул, бренд запчасти, совместимость brand/model).
- `/listing/[shortId]` — условный рендер блока запчасти.
- `/parts` — витрина категорий (server component).
- Секция «Запчасти и разборки» на главной (горизонтальный скролл топ-категорий).
- i18n: новые ключи в `messages/ru.json` (секция `parts.*`).
- Storybook-сториз для `PartsCategoryCard`, `CompatibilityPicker`, `PartConditionBadge`, `PartNumberChip`.
- Playwright-тест: подать запчасть → найти через поиск → открыть карточку.

### W14 — Dismantlers & Dealer Type (depends on W11, параллель с W13)

**Границы:** `apps/web` + `apps/api` (dealer type CRUD) + `apps/admin` (новая вкладка «Тип дилера» в админке).

**DoD:**
- Дилер при регистрации выбирает `DealerType` (DEALERSHIP / DISMANTLING / PARTS_SHOP).
- Страница `/dismantlers` — список разборок по регионам с фильтром.
- SellerPage (из W9) — бейдж «Авторазборка» / «Магазин запчастей» / «Автосалон».
- Моб-админка — фильтр дилеров по типу.

### W15 — Parts Mobile (depends on W13, independent, низкий приоритет)

**Границы:** `apps/mobile` (React Native) — повтор web-фичи на мобилке.

**DoD:** подача, поиск, детальная запчасти работают в мобильном приложении. Storybook / Detox-тесты.

---

## 7. Не входит в MVP (оставляем на V2+)

- Запросы на покупку (`PART_REQUEST`) — W16.
- Доставка / интеграция СДЭК/Почта России — W17.
- Каталог OEM с картинками (типа Exist/Emex) — W18 (сложно, дорого по лицензированию).
- AI-подбор запчасти по фото (PartAI) — долгосрочно.
- Обратные совместимости (WD-запчасть → авто) — через фасет `compatibleBrandIds`, а не реверс-таблицу.

---

## 8. Риски / ESCALATE-лист

Эти решения **оркестратор не принимает сам**, ждёт пользователя:

1. **Платность размещения запчастей** — разборки могут заспамить. Решение: начнём бесплатно как авто, ограничение «не больше 50 активных на пользователя». Платные тарифы — после набора аудитории.
2. **Интеграция с внешними каталогами OEM** (Exist, Autodoc, laximo) — лицензионные соглашения, бюджет. Откладываем.
3. **Автоматическая модерация артикулов** — легко заспамить фейковыми номерами. Пока полагаемся на общий антифрод (трек K).

---

## 9. Общие инварианты для всех треков

- **Ничего не ломать для существующих авто-объявлений.** Миграции аддитивные, дефолт `kind=VEHICLE`. Все старые запросы `GET /v1/listings` работают без изменений.
- **Категория `parts/*` не смешивается с `cars-*`.** Фильтр по `kind` в поиске критичен.
- **i18n-ключи всегда новые** (`parts.*`), не трогаем `listings.*`.
- **Контракты в `docs/API.md` и `docs/DATABASE.md` фиксируем в W11.** W12–W15 не меняют контракты, если нужно — `[contract-change]` PR.
- **Mobile-first** для всех новых UI.

---

## 10. Очерёдность запуска оркестратором

```
1. W11 (sequential, ~6–10 часов агента)
   └─ завершается → запуск W12 + W14 параллельно
      W12 (~8–12 часов)
      W14 (~4–6 часов)
2. W12 завершается → запуск W13
   └─ W13 (~10–14 часов, самый большой трек)
3. W13 завершается → опциональный W15 (moбилка, можно отложить)
```

Оркестратор в текущей сессии запускает **только W11**. После его завершения — решает по policy, ставить W12/W14 или эскалировать если в миграции что-то подозрительное.
