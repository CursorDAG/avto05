# Changelog — Track C (Listings)

Все заметные изменения трека C. Формат — Keep a Changelog, версионирование
привязано к подзадачам ROADMAP (C1, C2, ...).

## [Unreleased]

### [contract-change 2026-10-31] Независимые продвижения (ListingPromotion)

- Убрано единственное поле `Listing.promotionType/promotedUntil` — вместо него
  таблица `ListingPromotion` (`listingId + type + until`, уникальность по
  `(listingId, type)`). «Срочно» и «ТОП» теперь могут быть активны
  одновременно; применение одного типа не отменяет другой, повторное
  применение того же типа продлевает срок. Миграция
  `20261031224000_listing_promotions` переносит legacy-значения и дропает
  колонки.
- `ListingDto`/`ListingListItem` отдают `promotions: Array<{type, until}>`
  (только активные, сорт по весу). Все выборки листингов подтягивают
  `promotions: true`.
- `POST /listings/:id/apply-credit` использует общий `mergePromotions` из
  `@avto05/validators`: бонусный кредит списывается только за свой тип и
  больше не перезаписывает чужое продвижение.
- Payload `listing.promotion-changed` — `{ listingId, promotions[], reason, action? }`.

### Q1 — Upgrade `GET /listings/:id/similar` до weighted content-based scoring

Non-breaking улучшение C5 (алгоритм + опциональные поля ответа). Публичный
контракт (`items` + `page`) сохранён; дополнительно появились опциональные
`score` на каждом item и `cached` / `generatedAt` на уровне ответа.

- Выделена чистая функция `similar.scoring.ts` (`scoreSimilar(target, candidate)`).
  Веса по спецификации Q1:
  - same category → +100,
  - same make+model → +80, same make only → +30,
  - year diff ≤1 → +20, ≤3 → +10 (bins взаимоисключающие),
  - price ratio [0.8..1.2] → +30, [0.6..1.4] → +15 (bins взаимоисключающие),
  - same region → +15,
  - self или не-`PUBLISHED` кандидат → -1000.
    Табличные unit-тесты — `__tests__/similar.scoring.spec.ts` (13 кейсов).
- `similar.service.ts` переписан:
  - Выборка Prisma `findMany` по `categoryId + brandId + status=PUBLISHED + deletedAt null + id != seedId`, `take 50`, `orderBy publishedAt desc` — пул кандидатов.
  - In-memory scoring + сортировка по `compareByScoreDesc` с детерминированным тай-брейком по id, затем `slice(0, limit)`.
  - Query `?limit=1..24`, default `12`, clamped.
  - Redis cache с ключом `listing:similar:{seedId}:{limit}`, TTL `1800s` (вместо прежних `300s`), повреждённый кеш игнорируется.
  - Ответ: `{ items: (ListingListItem & { score })[], page, cached, generatedAt }`. Поля `cached`/`generatedAt` — optional в Zod-схеме.
  - Header `X-Cache: hit|miss` в controller.
- `ListingsController.getSimilar`: добавлен Zod-pipe `ListingSimilarQuery` (limit), `@Res({ passthrough: true })` для установки `X-Cache` без обхода сериализатора.
- `packages/validators/src/listings.ts`:
  - `ListingSimilarItem = ListingListItem.extend({ score: z.number().int().optional() })`,
  - `ListingSimilarQuery = { limit: coerce(int, 1..24, default 12) }`,
  - `ListingSimilarResponse` — items + page (совместимо с PageOf) + `cached?` + `generatedAt?`.
- Тесты сервиса — `__tests__/similar.service.spec.ts` (11 кейсов: 404-шлейф, cache hit без Prisma, cache miss с записью ключа и TTL, фильтры WHERE, clamp limit верх/низ/default, сорт DESC, corrupted cache).
- Старый 3-стадийный каскад (with region → drop region → drop model) удалён — выборка теперь одношаговая по `category+brand`; fallback реализован через scoring (низкий score при недостаче признаков).

### Контракт

Non-breaking:

- `items`, `page` сохранены,
- `score` на item — **optional** (клиенты без schema-check игнорируют),
- `cached`, `generatedAt` — **optional**.

`docs/API.md` не требует `[contract-change]` PR — добавляются только optional
поля, сигнатура `GET /listings/:id/similar` сохраняется (новый query `limit`
— optional с default `12`, прежние вызовы без query продолжают работать).

### C5 — `GET /listings/:id/similar`

- `similar.service.ts` — три каскадных шага деградации поиска:
  1. `brandId + modelId + year±2 + regionId`,
  2. дроп `regionId` (если `< 6` результатов),
  3. дроп `modelId` (если всё ещё `< 6`).
- Сортировка `ABS(price - seed.price) ASC, ABS(year - seed.year) ASC`,
  `LIMIT 12`. Через `Prisma.$queryRaw` (нужны `ABS()` и dynamic
  `WHERE`-блоки), id-выборка → батч-load с `include: { photos: true }`
  для маппинга в `ListingListItem`.
- Кеш на `listing:similar:{seedId}` в Redis, TTL 5 минут.
- Поддержан `shortId`. 404, если seed не существует, soft-deleted или
  не `PUBLISHED`.
- Endpoint публичный (`@Public()`), формат ответа —
  `{ items: ListingListItem[], page: { nextCursor: null, limit } }`.
- Миграция
  `packages/db/prisma/migrations/0004_listing_similar_index/migration.sql`
  — композитный индекс `(brandId, modelId, status, year)` под план
  `Bitmap Index Scan` для деградирующих запросов.

### C6 — Авто-экспирация PUBLISHED → EXPIRED

- Новый процессор `apps/worker/src/processors/listing-expire.processor.ts`.
  - BullMQ `Worker` для очереди `listing.expire` (`QUEUES.listingExpire`).
  - Cron-расписание через `queue.upsertJobScheduler(...)` с pattern
    `0 * * * *` (раз в час, идемпотентно).
  - `runExpireBatch()`: чанки по 100, transaction-per-chunk
    (`Listing.updateMany` PUBLISHED→EXPIRED + `ListingHistory` записи
    `action='EXPIRED'`, `actorId=null`, `actorRole=null`).
- `WORKER_INLINE=1` тоже стартует expire-runtime через
  `InlineWorkerHost` (для CI/dev).
- Env-переменные: `LISTING_EXPIRY_DAYS` (default `60`), валидируется
  и в api, и в worker.

### Tech-debt fixes из ревью PR-2

- Удалён `PhotoRateLimitService` (Redis-INCR ad-hoc).
  Лимиты теперь в `@nestjs/throttler` через `@Throttle()`:
  - `POST /listings` — 30 / 24h,
  - `POST /listings/:id/submit` — 5 / 1h,
  - `POST /listings/:id/photos/upload-url` — 60 / 1h.
- Reorder при невалидных `orderedIds` теперь возвращает `422` с
  `application/problem+json`, `type=urn:avto05:listing:photo-mismatch`,
  `code=listing.photo.mismatch`. Тело включает массивы
  `unknownPhotoIds`, `missingPhotoIds`, флаг `duplicates`.
- Cross-listing pHash-дедупликация теперь использует hamming distance
  с настраиваемым порогом (env `LISTING_PHOTO_DHASH_DUP_THRESHOLD`,
  default `4`). Точное совпадение (`= 0`) — частный случай.

### Тесты

- `apps/api/.../__tests__/photos.service.spec.ts` — 8 тестов
  (`presignUpload` x4, `confirm` x2, `reorder` 422 problem+json x2).
- `apps/worker/src/__tests__/listing-expire.spec.ts` — 3 теста
  (cutoff filter, no-op, chunking ≥250 строк).

### Env-переменные (новые)

api: `LISTING_PHOTO_DHASH_DUP_THRESHOLD`, `LISTING_EXPIRY_DAYS`.
worker: `LISTING_PHOTO_DHASH_DUP_THRESHOLD`, `LISTING_EXPIRY_DAYS`.

### Известный tech-debt (вне DoD трека C)

- `sharp` присутствует в зависимостях `apps/api` транзитивно через
  `@avto05/worker` (нужен для `WORKER_INLINE=1`). В prod, где воркер
  отдельным процессом, можно вынести через `pnpm --filter ... -P`
  при сборке api-образа.
- MinIO `anonymous read` на bucket — только dev. В prod CORS и
  публичный read настраиваются через `PutBucketCors` / Terraform или
  через CDN-edge (S3 origin закрыт).

- Новый модуль `apps/api/src/modules/storage/` со `S3Service` (AWS SDK v3,
  совместим с MinIO, `forcePathStyle=true` по умолчанию).
- `ListingPhotosController` — `POST /listings/:id/photos/upload-url`,
  `POST /listings/:id/photos`, `POST /listings/:id/photos/reorder`,
  `DELETE /listings/:id/photos/:photoId`.
- Pre-signed PUT с явными condition-полями: `Content-Type` whitelist
  (`image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif`)
  и `Content-Length` ≤ 10MB. TTL — 600 секунд по умолчанию.
- Подтверждение через `POST /listings/:id/photos`:
  - HEAD-запрос к S3 (объект существует),
  - проверка размера и `Content-Type` (whitelist),
  - проверка `fileKey` начинается с `listings/{listingId}/photos/`
    (защита от cross-listing подмены),
  - запись `ListingPhoto` (placeholder url=originalKey, dimensions=0)
    - аудит-запись + enqueue job в очередь `listing.image`.
- Reorder: транзакционный `update` с проверкой, что все `orderedIds`
  принадлежат этому listing и покрывают весь набор фото.
- Лимит 30 фото на объявление; превышение — `409 Conflict`.
- ULID в имени файла (лексикографически = порядок загрузки):
  `listings/{listingId}/photos/{ulid}.{ext}`.

### C3 — Rate limit (временно)

- `PhotoRateLimitService` — Redis-INCR rolling-bucket per user-час, лимит
  60 presigned-URL/час (env `LISTING_PHOTO_PRESIGN_PER_HOUR`).
- Ad-hoc реализация на время отсутствия `@nestjs/throttler`. После того,
  как трек A зарегистрирует `ThrottlerModule.forRoot` глобально —
  заменим на `@Throttle()` декоратор и удалим сервис.

### C4 — Worker bootstrap (skeleton)

- Новый workspace-пакет `apps/worker` (Nest-less, плоский ESM).
  `pnpm --filter @avto05/worker dev` поднимает воркер.
- Реестр очередей — `packages/types/src/queues.ts`, экспорт через
  `@avto05/types`. Имена зарезервированы под все треки
  (mail, mxCheck, whatsappOtp, meiliIndex).
- `processors/listing-image.processor.ts` — sharp pipeline:
  - EXIF strip + auto-orient (`sharp().rotate().withMetadata({})`),
  - 3 размера × 3 формата = 9 файлов на фото:
    - `thumb` (320), `card` (640), `full` (1920),
    - `avif`, `webp`, `jpeg` (mozjpeg);
  - 64-битный dHash (9×8 grayscale, без supply-chain зависимости),
  - дедупликация в рамках того же listing → удаление дубликата,
  - cross-listing совпадение pHash → запись
    `ListingHistory.action = 'POSSIBLE_DUPLICATE_PHOTO'` (для трека E).
- `WORKER_INLINE=1` (по умолчанию `1` в dev) — `InlineWorkerHost`
  внутри `apps/api` запускает тот же `createListingImageWorker`,
  чтобы не нужно было держать второй процесс на dev/CI/e2e.
- Лёгкий `/health` + `/ready` endpoints на отдельном http-сервере
  (без Nest HTTP-стэка) — для healthcheck в `infra/compose/dev.yml`.

### Инфра

- `infra/compose/dev.yml`:
  - `MINIO_API_CORS_ALLOW_ORIGIN` — глобальный CORS allowlist для
    presigned-PUT из браузера (`NEXT_PUBLIC_SITE_URL`,
    `admin` URL).
  - Новый job-сервис `minio-init` на образе `minio/mc` создаёт bucket
    `${S3_BUCKET}` и ставит anonymous read для отдачи фото через
    публичный CDN/Nginx.

### Контракты

- `[contract-change]`: добавлен `PhotoUploadUrlRequest` в
  `packages/validators/src/listings.ts` (поля `contentType`,
  `contentLength`). Обновлён `openapi.ts` — путь
  `POST /listings/{id}/photos/upload-url` теперь принимает body.
  Изменение чисто аддитивное; старая сигнатура без body не была
  реализована, поэтому не ломает потребителей.

### Правка C2 — price-history visibility

- Раньше: для не-`PUBLISHED` возвращался `{ items: [] }`.
- Теперь: `404` для статусов, недоступных публично
  (`DRAFT`, `SUBMITTED`, `NEEDS_HUMAN`, `NEEDS_EDIT`, `REJECTED`,
  `AUTO_APPROVED`); `items` (в т.ч. пустой) — для
  `PUBLISHED`/`SOLD`/`ARCHIVED`/`EXPIRED`/`REPORTED`. Автор/staff
  видят историю в любом статусе через `OptionalJwtAuthGuard`.

### Тесты

- `apps/worker/src/__tests__/dhash.spec.ts` — 5 кейсов (формат,
  стабильность, разница, hamming distance).

### Env-переменные

Новые / используемые api:
`S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`,
`S3_BUCKET`, `S3_FORCE_PATH_STYLE`, `S3_PUBLIC_BASE_URL`,
`LISTING_PHOTO_MAX_BYTES`, `LISTING_PHOTO_PRESIGN_TTL_SECONDS`,
`LISTING_PHOTO_PRESIGN_PER_HOUR`, `WORKER_INLINE`.

Новые worker:
`WORKER_PORT`, `WORKER_HOST`, `WORKER_CONCURRENCY`,
`IMAGE_VARIANT_QUALITY_AVIF`, `IMAGE_VARIANT_QUALITY_WEBP`,
`IMAGE_VARIANT_QUALITY_JPEG`. Те же `S3_*` и `DATABASE_URL`/`REDIS_URL`.

### Зависимости

api: `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `ulid`,
`sharp`, `exifr`, `@avto05/worker`, `@avto05/types`.
worker (новый): `@aws-sdk/client-s3`, `bullmq`, `sharp`, `exifr`,
`ioredis`, `pino`, `pino-pretty`, `@avto05/db`, `@avto05/types`.

### TODO (следующие подзадачи)

- C5: `GET /listings/:id/similar` — SQL-вариант с расширением
  радиуса (regionId → all-of-RF → only brand).
- C6: cron-репитер в worker для авто-экспирации 60 дней.
- Заменить `PhotoRateLimitService` на `@nestjs/throttler` после A7.
- Production-CORS на S3 — отдельный init-script или Terraform
  (`PutBucketCors`), MinIO env-allowlist годится только для dev.

## C1 — CRUD `/listings`

- `apps/api/src/modules/listings/`: модуль, сервис, контроллер, mapper,
  генератор `shortId` (Crockford base32 без неоднозначных символов).
- Контракты — без изменений; используются существующие Zod-схемы из
  `@avto05/validators`.
- Endpoints: `GET/POST /listings`, `PATCH/DELETE /listings/:id`,
  `POST /listings/:id/submit|archive|sold`, `GET /me/listings`,
  `GET /users/:id/listings`. Все ID-параметры принимают как `cuid2`,
  так и `shortId`.
- Глобальный `JwtAuthGuard` (`APP_GUARD`) защищает всё по умолчанию;
  публичные эндпоинты помечены `@Public()`. Для `GET /listings/:id`
  добавлен `OptionalJwtAuthGuard` — чтобы автор/staff видели свои не
  опубликованные объявления.
- Каталожные ссылки (`brand/model/region/city/category/generation/trim`)
  валидируются через Prisma в `resolveCatalogRefs()` —
  без HTTP-обращения к `/catalog/*`.

## C2 — Статусы, переходы, история, цена

- `state-machine.ts` — таблица допустимых переходов
  `ListingStatus → ListingStatus[]`, `assertTransition()`.
- `history.service.ts` — типизированная запись `ListingHistory`,
  принимает `Prisma.TransactionClient` для атомарной записи в
  одной транзакции с `Listing.update`.
- На каждый user-driven переход (`CREATED`, `UPDATED`, `SUBMITTED`,
  `ARCHIVED`, `SOLD`, `SOFT_DELETED`) пишется audit-запись.
- `PRICE_CHANGED` — отдельная audit-запись при `PATCH /listings/:id`,
  если изменился `price` или `currency` и статус — `PUBLISHED`.
  В `DRAFT` редактирование цены историю не пишет.
- Миграция `packages/db/prisma/migrations/0003_listing_history_action_index`:
  индекс `(listingId, action, createdAt DESC)`.

## Тесты (C1+C2)

- `state-machine.spec.ts` — 9 кейсов.
- `short-id.spec.ts` — 4 кейса.
