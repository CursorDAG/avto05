# Listings module — Track C

NestJS-модуль объявлений: CRUD, state-machine статусов, audit-log через
`ListingHistory`, проекция истории цен.

## Контракты

Источник правды — `@avto05/validators` / `packages/validators/src/listings.ts`.
Не править DTO здесь, изменения схем — отдельным `[contract-change]` PR.

Поддерживаемые роуты (фаза C1+C2):

| Метод  | Путь                              | Auth     |
| ------ | --------------------------------- | -------- |
| GET    | `/v1/listings/:id`                | optional |
| POST   | `/v1/listings`                    | required |
| PATCH  | `/v1/listings/:id`                | required |
| DELETE | `/v1/listings/:id`                | required |
| POST   | `/v1/listings/:id/submit`         | required |
| POST   | `/v1/listings/:id/archive`        | required |
| POST   | `/v1/listings/:id/sold`           | required |
| GET    | `/v1/listings/:id/price-history`  | public   |
| GET    | `/v1/listings/:id/similar`        | public   |
| GET    | `/v1/me/listings`                 | required |
| GET    | `/v1/users/:id/listings`          | public   |
| POST   | `/v1/listings/:id/photos/upload-url` | required |
| POST   | `/v1/listings/:id/photos`         | required |
| POST   | `/v1/listings/:id/photos/reorder` | required |
| DELETE | `/v1/listings/:id/photos/:photoId` | required |

`:id` принимает как `cuid2`, так и публичный `shortId` (6-символьный
Crockford base32 без 0/1/I/L/O/U).

Эндпоинты, оставленные на следующие подзадачи трека:

- `C3`: `/listings/:id/photos*`, `/photos/upload-url`, `/photos/reorder`.
- `C4`: воркер ресайза/AVIF/EXIF/pHash в `apps/worker`.
- `C5`: `GET /listings/:id/similar`.
- `C6`: cron-экспирация в `apps/worker` (BullMQ Repeat).

Поиск/листинг `GET /listings` с фильтрами — трек D (Search).
Платное продвижение `/promote` — трек Billing. Жалобы `/report` — Reports.
Модераторские маршруты `/mod/listings/*` — трек E.

## State-machine

Узлы — `enum ListingStatus` из `@prisma/client`.
Допустимые переходы — `state-machine.ts`. На каждый успешный переход
сервис записывает строку в `ListingHistory` (action — см.
`history.service.ts → HistoryAction`).

Ключевые переходы:

```
DRAFT      → SUBMITTED, ARCHIVED
SUBMITTED  → AUTO_APPROVED | NEEDS_HUMAN | PUBLISHED | REJECTED | NEEDS_EDIT
PUBLISHED  → ARCHIVED | SOLD | EXPIRED | REPORTED | NEEDS_EDIT
ARCHIVED   → SUBMITTED   (revival)
EXPIRED    → SUBMITTED   (republish)
SOLD       → ARCHIVED
NEEDS_EDIT → DRAFT | SUBMITTED | ARCHIVED
REJECTED   → DRAFT | ARCHIVED
```

Любой запрещённый переход → `Error` из `assertTransition()`. В контроллере
ловится глобальным фильтром и преобразуется в 422 Problem+JSON.

Все user-driven переходы внутри `apps/api` идут через
`ListingsService.*`. Модераторские/worker-переходы (`PUBLISH`, `EXPIRE`)
будут добавлены треками E и C4 на тот же сервис методом-предметным:
ничего напрямую в Prisma из контроллеров.

## Авторизация

- Глобальный `JwtAuthGuard` (APP_GUARD) защищает всё; публичные роуты
  помечены `@Public()`.
- `GET /listings/:id` использует `@Public()` + `OptionalJwtAuthGuard`,
  чтобы автор/staff видели свои нечерновые статусы (`DRAFT`,
  `SUBMITTED`, `NEEDS_EDIT`, `REJECTED`).
- Модификация — owner-only. Проверка в сервисе:
  `authorId === user.id || role ∈ {MODERATOR, ADMIN, SUPERADMIN}`.

## История цены

- Хранится в `ListingHistory` с `action='PRICE_CHANGED'` (без отдельной
  таблицы, см. `history.service.ts`).
- Запись пишется в той же транзакции, что и `PATCH /listings/:id`,
  только если статус `PUBLISHED` — иначе график будет шумным от правок
  черновика.
- Проекция `GET /listings/:id/price-history` доступна только для
  PUBLISHED-объявлений.
- Индекс `ListingHistory_listingId_action_createdAt_idx` —
  миграция `0003_listing_history_action_index`.

## Проверка готовности к публикации

`POST /listings/:id/submit` валидирует обязательные поля
(`assertReadyForSubmission`):
title ≥ 8, description ≥ 20, price > 0, year ≥ 1900, mileage установлен,
≥ 1 фото. При нарушении — 409 Conflict с перечнем недостающих полей.

Возвращает `{ id, status: 'SUBMITTED', requiresPhoneVerification }`.
Флаг `requiresPhoneVerification` сообщает фронту, нужно ли вести
пользователя на WhatsApp-OTP (по контракту трека A).

## Зависимости и env

Дополнительные env-переменные трека C:

- `LISTING_PHOTO_MAX_BYTES` — лимит на загружаемое фото (default 10 MB).
- `LISTING_PHOTO_PRESIGN_TTL_SECONDS` — TTL pre-signed PUT (default 600).
- `LISTING_PHOTO_DHASH_DUP_THRESHOLD` — hamming-distance порог для
  cross-listing pHash дубликатов (default 4, диапазон 0..64).
- `LISTING_EXPIRY_DAYS` — TTL `PUBLISHED` объявления до auto-EXPIRED
  (default 60).
- `WORKER_INLINE` — `1` (dev/CI) запускает воркеры внутри api-процесса.
  В prod должен быть `0`, воркер — отдельный сервис `apps/worker`.

## Rate limit

Через `@nestjs/throttler` (см. трек A, `AppThrottlerModule` глобально):

- `POST /listings` — 30 / 24h на пользователя.
- `POST /listings/:id/submit` — 5 / 1h.
- `POST /listings/:id/photos/upload-url` — 60 / 1h.

Превышение → `429 Too Many Requests` (problem+json) с `Retry-After`.

## Reorder ошибки

При несовпадении набора `orderedIds` с реальным набором фото объявления —
`422 Unprocessable Entity` с `application/problem+json`,
`type=urn:avto05:listing:photo-mismatch`. В теле:
`unknownPhotoIds: string[]`, `missingPhotoIds: string[]`,
`duplicates: boolean`.

## MinIO в production — внимание

Текущая конфигурация `infra/compose/dev.yml` ставит на bucket
**anonymous read** через `mc anonymous set download` — это допустимо
**только для dev**. В prod публичная отдача фото должна идти через CDN
(S3-origin закрыт), а CORS — через `PutBucketCors` (Terraform/IaC),
а не через `MINIO_API_CORS_ALLOW_ORIGIN`.

## TODO (вне DoD трека C)

- E: `POSSIBLE_DUPLICATE_PHOTO` события из worker → модераторская
  очередь.
- D: индексирование `Listing` в Meilisearch на `action='PUBLISHED'`.
