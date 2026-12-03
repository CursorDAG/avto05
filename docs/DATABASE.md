# DATABASE.md — Avto05.ru

PostgreSQL 16 + Prisma. Схема ниже — стартовая, рассчитана на расширение под универсальную доску. Комментарии — пояснения, не часть schema.prisma.

## Принципы схемы

- `id` — `cuid2` (короткий, URL-friendly), не autoincrement (предотвращает enumeration).
- `createdAt` / `updatedAt` везде.
- `deletedAt` — soft delete для `User`, `Listing`, `Message`. Хард-удаление — фоном через 30 дней + по требованию пользователя (152-ФЗ).
- Денормализация для частого чтения: `Listing.brandName`, `Listing.modelName`, `Listing.regionName` — снимки строк на момент публикации, чтобы не джойнить при выдаче.
- JSONB для расширяемых атрибутов: `Listing.attributes` — поля специфичные для категории. Под капотом валидируется Zod-схемой по `categoryId`.
- Полнотекстовый поиск делегирован Meilisearch, в БД хранится канонический источник.

## Сущности

### User

```
User {
  id              String   @id
  email           String   @unique     // основной идентификатор, ручной ввод
  emailVerifiedAt DateTime?
  passwordHash    String                // Argon2id, обязательно
  name            String
  avatarUrl       String?
  role            UserRole @default(USER)
  status          UserStatus @default(ACTIVE)  // PENDING_EMAIL | ACTIVE | BANNED | DELETED
  rating          Float    @default(0)
  reviewsCount    Int      @default(0)
  isDealer        Boolean  @default(false)
  dealerProfileId String?  @unique
  region          String?              // ISO subdivision RU-DA, RU-CE и т.д.
  city            String?
  lastSeenAt      DateTime?
  mfaSecretEnc      String?            // [mfa] TOTP-секрет, AES-256-GCM
  mfaEnabledAt      DateTime?          // null = настройка не завершена
  mfaRecoveryHashes String[] @default([]) // sha256 резервных кодов
  mfaLastStep       Int?               // защита от повторного TOTP-кода
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
  deletedAt       DateTime?
}

UserRole: USER | DEALER | MODERATOR | ADMIN | SUPERADMIN
UserStatus: PENDING_EMAIL | ACTIVE | BANNED | DELETED
```

> Телефон **не** хранится напрямую в `User`. Используется отдельная сущность `VerifiedPhone`, наполняемая при верификации через WhatsApp (см. `AUTH_AND_VERIFICATION.md`).

### Session / RefreshToken

```
RefreshToken {
  id           String @id
  userId       String
  tokenHash    String @unique          // храним hash, не сам токен
  deviceId     String                  // fingerprint
  userAgent    String
  ip           String
  expiresAt    DateTime
  revokedAt    DateTime?
  rotatedFromId String?                // chain для reuse-detection
  createdAt    DateTime @default(now())
}
```

### OTP / Верификация (см. `docs/AUTH_AND_VERIFICATION.md`)

```
OtpAttempt {
  id           String @id
  userId       String?                  // null при регистрации (когда юзера ещё нет)
  purpose      OtpPurpose               // PHONE_VERIFICATION | EMAIL_VERIFICATION | PASSWORD_RESET
  channel      OtpChannel               // WHATSAPP | EMAIL
  target       String                   // phone или email
  codeHash     String
  expiresAt    DateTime
  attemptsLeft Int @default(5)
  consumedAt   DateTime?
  providerId   String?                  // id у Green API / UniSender
  linkedListingId String?               // если запрос в контексте объявления
  ip           String
  userAgent    String?
  createdAt    DateTime @default(now())
  @@index([userId, createdAt])
  @@index([target, createdAt])
}

VerifiedPhone {
  id          String @id
  userId      String
  phone       String                    // +7XXXXXXXXXX
  verifiedAt  DateTime
  verifiedVia OtpChannel                // WHATSAPP | EMAIL (fallback)
  isPrimary   Boolean @default(false)
  @@unique([userId, phone])
  @@index([phone])                      // для антифрода: 1 phone → не более 5 user
}

OtpPurpose: PHONE_VERIFICATION | EMAIL_VERIFICATION | PASSWORD_RESET
OtpChannel: WHATSAPP | EMAIL
```

> [contract-change 2026-12-03] `Listing.contactPhone` — **необязательное** поле
> (миграция `20261203120000_listing_contact_phone`). Заполняется из формы объявления,
> нормализуется в E.164. Существующие объявления забэкфиллшены подтверждённым номером
> автора, чтобы у них не пропала кнопка звонка. Подтверждённость (`contactPhoneVerified`
> в DTO) вычисляется сопоставлением с `VerifiedPhone` в момент чтения; публикация
> объявления без номера разрешена.

### Verification (паспорт + СТС)

```
VerificationRequest {
  id          String @id
  userId      String @unique
  passportDocUrl String
  vehicleDocUrl  String?
  status      VerificationStatus       // PENDING | APPROVED | REJECTED
  rejectReason String?
  reviewedBy   String?                 // moderator id
  reviewedAt   DateTime?
  createdAt    DateTime @default(now())
}
```

### DealerProfile

```
DealerProfile {
  id           String @id
  ownerUserId  String @unique
  companyName  String
  inn          String
  ogrn         String?
  legalAddress String
  contactPhone String
  contactEmail String
  logoUrl      String?
  description  String?
  websiteUrl   String?
  workingHours Json?                   // [{ day, from, to }]
  status       DealerStatus            // PENDING | ACTIVE | SUSPENDED
  createdAt    DateTime @default(now())
}
```

### Catalog (справочники авто)

```
Brand {
  id        String @id
  slug      String @unique             // "toyota"
  name      String
  logoUrl   String?
  popular   Boolean @default(false)
  sortOrder Int @default(0)
}

Model {
  id        String @id
  brandId   String
  slug      String                     // "camry"
  name      String
  bodyTypes BodyType[]                 // enum array
  @@unique([brandId, slug])
}

Generation {
  id         String @id
  modelId    String
  name       String                    // "XV70 (2017—)"
  yearStart  Int
  yearEnd    Int?
  imageUrl   String?
}

Trim {                                 // комплектация (опц.)
  id            String @id
  generationId  String
  name          String
  enginePower   Int?
  engineVolume  Float?
  fuelType      FuelType
  transmission  Transmission
  drive         DriveType
}

BodyType: SEDAN | HATCHBACK | WAGON | SUV | COUPE | CABRIO | PICKUP | MINIVAN | LIFTBACK | CROSSOVER | LIMO
FuelType: PETROL | DIESEL | HYBRID | ELECTRIC | GAS_LPG | GAS_CNG
Transmission: MANUAL | AUTOMATIC | ROBOT | CVT
DriveType: FWD | RWD | AWD
```

### Geo

```
Region {
  id    String @id
  iso   String @unique                 // "RU-DA"
  name  String                         // "Республика Дагестан"
  fias  String?                        // ФИАС код
}

City {
  id        String @id
  regionId  String
  name      String
  population Int?
  lat       Float
  lng       Float
  popular   Boolean @default(false)
}
```

### Category (для будущего расширения)

```
Category {
  id          String @id
  parentId    String?
  slug        String @unique
  name        String
  iconUrl     String?
  attributesSchema Json                // JSON Schema для UI и валидации
  isActive    Boolean @default(true)
  sortOrder   Int
}
// MVP: единственная активная — "Автомобили с пробегом" (slug: cars-used).
// Позже: cars-new, motorcycles, commercial, parts, services, tires-wheels...
```

**Foundation статус (track-P, Phase 3).** Модель `Category` и поля
`Listing.categoryId` / `Listing.attributes` заложены в `0001_init` — новые
миграции в Phase 3 не создавались. Endpoints `/categories/*` (см. `API.md` →
«Categories») читают тот же ряд и отдают JSON Schema, указанную в
`Category.attributesSchema`. Версионирование схемы атрибутов через отдельную
таблицу отложено до Phase 4 и будет оформлено отдельным `[contract-change]` PR
когда появится первая обратно-несовместимая правка атрибутов.

### Listing

```
Listing {
  id              String @id
  shortId         String @unique       // 8-знач. для URL: /listing/AB12CD34
  authorId        String
  categoryId      String

  // Денормализованные данные для быстрой выдачи
  brandId         String
  brandName       String
  modelId         String
  modelName       String
  generationId    String?
  trimId          String?

  title           String               // "Toyota Camry 2018, 2.5 AT"
  description     String               // markdown lite (без HTML)
  price           Decimal              // RUB
  currency        Currency @default(RUB)
  isNegotiable    Boolean @default(false)
  isExchange      Boolean @default(false)

  year            Int
  mileage         Int                  // км
  vin             String?
  govPlate        String?              // отображаем замаскированно
  bodyType        BodyType
  fuelType        FuelType
  transmission    Transmission
  drive           DriveType
  enginePower     Int?
  engineVolume    Float?
  color           String
  ownersCount     Int?
  hasPts          Boolean?
  ptsType         PtsType?             // ORIGINAL | DUPLICATE | ELECTRONIC
  customsCleared  Boolean @default(true)
  condition       Condition            // NEW | USED | DAMAGED

  regionId        String
  regionName      String
  cityId          String
  cityName        String
  lat             Float?
  lng             Float?
  address         String?              // адрес/ориентир для карты (свободный текст, ≤200)
  // [contract-change 2026-12-03] контактный телефон объявления (E.164, nullable).
  // Необязателен: объявление публикуется и без него, тогда на карточке только чат.
  // Подтверждённость не хранится, а считается по VerifiedPhone автора.
  contactPhone    String?

  attributes      Json                 // расширяемые поля по категории

  status          ListingStatus
  publishedAt     DateTime?
  expiresAt       DateTime?            // авто-снятие через 60 дней
  rejectReason    String?
  moderatedById   String?
  moderatedAt     DateTime?

  viewsCount      Int @default(0)
  favoritesCount  Int @default(0)
  contactsCount   Int @default(0)      // кликов по «Позвонить»

  // антифрод
  contentHash     String?              // hash текста описания
  fraudScore      Float?
  duplicateOfId   String?

  // продвижения: 1..N записей ListingPromotion (см. ниже)
  promotions      ListingPromotion[]

  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
  deletedAt       DateTime?

  @@index([status, publishedAt])
  @@index([brandId, modelId, year])
  @@index([regionId, status])
  @@index([authorId, status])
}

ListingStatus: DRAFT | SUBMITTED | AUTO_APPROVED | NEEDS_HUMAN | PUBLISHED | REJECTED | NEEDS_EDIT | EXPIRED | SOLD | ARCHIVED | REPORTED

> [contract-change 2026-10-29] Категория `services` («Автосервисы», sortOrder 30) —
> новая корневая категория рядом с `cars-used`, `cars-new` и `parts`.
> Тарифы платных размещений: `TOP_7D` (features.kind=TOP) и `URGENT_3D`
> (features.kind=URGENT).
>
> [contract-change 2026-10-31] Независимые продвижения вместо одного поля
> `promotionType/promotedUntil`: таблица `ListingPromotion`. «Срочно» и «ТОП»
> могут быть активны одновременно, у каждого свой `until`; повторное применение
> того же типа продлевает срок. Бонусные кредиты и оплаченные тарифы применяют
> продвижения одинаково — через `mergePromotions` из `@avto05/validators`
> (единая доменная логика для API и воркера). Миграция
> `20261031224000_listing_promotions` переносит действующие значения и удаляет
> legacy-колонки.
PromotionType: BOOST | HIGHLIGHT | TOP | PREMIUM | URGENT   // [contract-change 2026-10-31] типы независимы: несколько могут быть активны одновременно
PtsType: ORIGINAL | DUPLICATE | ELECTRONIC
Condition: NEW | USED | DAMAGED
Currency: RUB | USD | EUR
```

### ListingPromotion

```
ListingPromotion {
  id         String        @id @default(cuid(2))
  listingId  String
  type       PromotionType
  until      DateTime
  createdAt  DateTime      @default(now())
  updatedAt  DateTime      @updatedAt

  @@unique([listingId, type])   // один действующий срок на тип
  @@index([type, until])
  @@index([until])
}
```

> [contract-change 2026-10-31] Одна запись = одно активное продвижение листинга.
> Набор не ограничен количеством типов, поэтому «Срочно» и «ТОП» сосуществуют.
> Применение типа ищет активную запись того же типа: если она есть — `until`
> увеличивается на длительность покупки (остаток + новая длительность), иначе
> создаётся новая запись; записи других типов не меняются. Истёкшие записи
> отбрасываются при следующем применении и не показываются в DTO.

### ListingPhoto

```
ListingPhoto {
  id         String @id
  listingId  String
  url        String
  thumbUrl   String
  width      Int
  height     Int
  sortOrder  Int
  pHash      String                    // 64-bit perceptual hash hex
  hasFace    Boolean?                  // ML-флаг
  hasPlate   Boolean?
  blurredPlateUrl String?
  exifStripped Boolean @default(true)
  createdAt  DateTime @default(now())
  @@index([listingId, sortOrder])
  @@index([pHash])
}
```

### ListingHistory (audit)

```
ListingHistory {
  id         String @id
  listingId  String
  actorId    String?
  actorRole  UserRole?
  action     String                    // STATUS_CHANGE | EDIT | PROMOTE | REPORT
  fromState  Json?
  toState    Json
  reason     String?
  createdAt  DateTime @default(now())
}
```

### Favorite / SavedSearch

```
Favorite {
  id        String @id
  userId    String
  listingId String
  createdAt DateTime @default(now())
  @@unique([userId, listingId])
}

SavedSearch {
  id            String @id
  userId        String
  name          String
  filters       Json                   // нормализованные параметры поиска
  notifyByPush  Boolean @default(true)
  notifyByEmail Boolean @default(false)
  notifyByTg    Boolean @default(false)
  lastNotifiedAt DateTime?
  createdAt     DateTime @default(now())
}
```

### Chat

```
Conversation {
  id          String @id
  listingId   String
  buyerId     String
  sellerId    String
  lastMessageAt DateTime?
  buyerMutedAt  DateTime?
  sellerMutedAt DateTime?
  closedAt    DateTime?
  createdAt   DateTime @default(now())
  @@unique([listingId, buyerId])
}

Message {
  id              String @id
  conversationId  String
  authorId        String
  body            String
  attachmentUrls  String[]
  systemType      String?              // OFFER, CONTACT_SHARED, NULL — обычное
  readAt          DateTime?
  deletedAt       DateTime?
  createdAt       DateTime @default(now())
  @@index([conversationId, createdAt])
}
```

### Reviews

```
Review {
  id            String @id
  authorId      String
  targetUserId  String
  conversationId String?               // привязка к реальному диалогу
  rating        Int                    // 1..5
  text          String
  type          ReviewType             // BUYER_TO_SELLER | SELLER_TO_BUYER
  status        ReviewStatus           // PENDING | APPROVED | REJECTED
  createdAt     DateTime @default(now())
  @@unique([authorId, conversationId])
}
```

### Moderation

```
ModerationConfig {                     // singleton row
  id                          Int    @id @default(1)
  premoderationEnabled        Boolean @default(true)
  newUserPremoderationCount   Int    @default(3)
  autoApproveScoreBelow       Float  @default(0.2)
  autoRejectScoreAbove        Float  @default(0.9)
  perCategory                 Json   // { categoryId: { enabled: bool } }
  stopWords                   String[]
  blacklistedPhones           String[]
  blacklistedEmails           String[]
  blacklistedIps              String[]
  updatedAt                   DateTime @updatedAt
  updatedBy                   String?
}

Report {
  id           String @id
  reporterId   String
  targetType   String                  // LISTING | USER | MESSAGE | REVIEW
  targetId     String
  reason       String
  comment      String?
  status       ReportStatus            // OPEN | IN_REVIEW | RESOLVED | REJECTED
  resolverId   String?
  resolution   String?
  createdAt    DateTime @default(now())
  resolvedAt   DateTime?
  @@index([targetType, targetId])
  @@index([status])
}
```

### Billing / Promotion

```
Tariff {
  id          String @id
  code        String @unique           // BASIC, DEALER_S, DEALER_M, BOOST, TOP_7D
  name        String
  priceRub    Int
  durationDays Int?
  features    Json
  isActive    Boolean @default(true)
}

Order {
  id          String @id
  userId      String
  tariffId    String
  listingId   String?                  // если продвижение
  amountRub   Int
  status      OrderStatus              // PENDING | PAID | FAILED | REFUNDED
  provider    String                   // YOOKASSA | TINKOFF
  providerId  String?
  paidAt      DateTime?
  createdAt   DateTime @default(now())
}

PromotionCredit {
  id, userId, type, quantity, source, note, expiresAt, createdById, createdAt
  // SIGNUP_BONUS: 2×URGENT + 1×TOP при регистрации; ADMIN_GRANT — из админки.
  // Списание: условный decrement quantity>0 в транзакции с обновлением Listing.
}

PaymentEvent {
  id          String @id
  orderId     String
  rawPayload  Json
  signatureValid Boolean
  createdAt   DateTime @default(now())
}
```

### Notifications

```
NotificationPreference {
  userId       String @id
  push         Boolean @default(true)
  email        Boolean @default(true)
  sms          Boolean @default(false)
  telegram     Boolean @default(false)
  telegramChatId String?
  channels     Json   // тонкая настройка по типам событий
}

Notification {
  id        String @id
  userId    String
  type      String                    // NEW_MESSAGE, LISTING_APPROVED, ...
  title     String
  body      String
  meta      Json
  readAt    DateTime?
  createdAt DateTime @default(now())
  @@index([userId, readAt])
}

DeviceToken {
  id        String @id
  userId    String
  platform  String                     // IOS | ANDROID | WEB
  token     String @unique
  appVersion String?
  lastSeen  DateTime
}
```

### Audit log (admin actions)

```
AdminAction {
  id        String @id
  actorId   String
  action    String                    // BAN_USER, EDIT_TARIFF, ...
  targetType String?
  targetId   String?
  payload    Json?
  ip         String
  userAgent  String
  createdAt  DateTime @default(now())
}
```

### View / Analytics events (опционально, лучше в PostHog)

Для критичных событий пишем дубликат в нашу БД:

```
ListingView {
  id        String @id
  listingId String
  userId    String?
  sessionId String
  source    String?                    // SEARCH, FEED, DIRECT, RECOMMENDATIONS
  createdAt DateTime @default(now())
  @@index([listingId, createdAt])
}
```

## Индексы и партиционирование

- `Listing` партиционируем по `status` (`PUBLISHED` — горячий партишн, остальные — холодные) при росте > 5М записей.
- `Message`, `ListingView` — партиционирование по месяцу при необходимости.
- GIN-индекс на `Listing.attributes` если будем фильтровать по JSONB полям.
- [2026-10-30] Индексы под сортировки публичной выдачи: `Listing(status, price)`,
  `Listing(status, mileage)`, `Listing(status, year)` — миграция
  `20261030120000_listing_sort_indexes`.

## Seed (минимальный для dev)

- ~50 популярных брендов авто, ~500 моделей, поколения для топ-100 моделей.
- 7 регионов СКФО, ~150 городов.
- 1 superadmin, 1 moderator, 5 demo users.
- 30 demo listings разных статусов.

Скрипт — `packages/db/seed/dev.ts`.

## Миграции

- Только через Prisma Migrate.
- Никогда не редактируем уже применённые миграции.
- Перед merge — review SQL diff.
- Бэкап перед prod миграцией обязателен.

## [track-W11] Parts foundation `[contract-change]`

Расширение схемы под объявления-запчасти и шины. Все изменения **аддитивные**: существующие авто-объявления продолжают работать без изменений (`kind` дефолт `VEHICLE`).

### Новые enums

```
ListingKind:     VEHICLE | PART | WHEEL | PART_REQUEST
PartCondition:   NEW | USED | REFURBISHED | FOR_REPAIR
PartOriginality: OEM | ORIGINAL | AFTERMARKET | UNKNOWN
DealerType:      DEALERSHIP | DISMANTLING | PARTS_SHOP | SERVICE_STATION
```

### Изменения существующих моделей

```
Listing {
  ...existing
  kind             ListingKind     @default(VEHICLE)
  partCondition    PartCondition?
  partOriginality  PartOriginality?
  partNumber       String?              // нормализованный артикул/OEM (uppercase, без пробелов/дефисов)
  partBrand        String?              // бренд запчасти (Bosch, Brembo) — отдельно от brandId авто
  partCategorySlug String?              // зеркало slug категории, для быстрых фильтров без JOIN

  partCompat ListingPartCompat[]

  @@index([kind, status, publishedAt])
  @@index([partNumber])
  @@index([kind, partCategorySlug, status])
}

DealerProfile {
  ...existing
  type DealerType @default(DEALERSHIP)

  @@index([type, status])
}
```

### Новая модель — совместимость запчасти с авто

```
ListingPartCompat {
  id           String   @id
  listingId    String   // FK → Listing (CASCADE)
  brandId      String   // FK → Brand   (RESTRICT)
  modelId      String?  // FK → Model   (SET NULL)
  generationId String?  // FK → Generation (SET NULL)
  yearFrom     Int?
  yearTo       Int?
  createdAt    DateTime @default(now())

  @@index([brandId, modelId])
  @@index([listingId])
}
```

Семантика: для `Listing.kind=PART` обязателен ≥1 элемент `ListingPartCompat`. Для `kind=WHEEL` совместимость опциональна (универсальные шины).

### Категории `parts/*`

Корневой slug — `parts`. Дерево категорий заполняется идемпотентным seed-скриптом (`packages/db/prisma/seed/parts-categories.ts`, ~45 категорий: 16 первого уровня + ~29 второго). `Category.attributesSchema` содержит JSON-описание полей атрибутов:

```
{ fields: [
  { name, type: "enum"|"string"|"number"|"boolean", label, required?, enum?, maxLength?, min?, max? }
]}
```

`enum`-значения распознаются по имени (`PartCondition`, `PartOriginality`, `WheelTireSeason`). Категория `parts/wheels-tires` и её дети используют расширенную схему (`diameter`, `width`, `profile`, `loadIndex`, `speedIndex`, `season`, `pcd`, `offset`).

### Миграция

`packages/db/prisma/migrations/20260511101033_w11_parts_foundation/` — добавляет 4 enum, новые колонки на `Listing`/`DealerProfile`, таблицу `ListingPartCompat` с FK и тремя новыми индексами на `Listing`.
