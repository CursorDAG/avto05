# API.md — Avto05.ru

REST + WebSocket. Контракт един для web, mobile, telegram-bot. Используется как источник правды для генерации SDK.

## Базовое

- **Base URL prod:** `https://api.avto05.ru/v1`
- **Base URL dev:** `http://localhost:4000/v1`
- **Формат:** JSON, UTF-8.
- **Аутентификация:** `Authorization: Bearer <accessToken>` (JWT, RS256).
- **Локаль:** `Accept-Language: ru` (по умолчанию).
- **Идемпотентность:** `Idempotency-Key: <uuid>` для POST, изменяющих состояние оплат/платежей.
- **Версионирование:** `/v1`, `/v2` ... Старая версия живёт ≥6 мес после релиза новой.
- **OpenAPI спека:** `https://api.avto05.ru/v1/openapi.json` — генерится из NestJS, публикуется в Swagger UI на `/docs`.
- **Pagination:** cursor-based (`?cursor=...&limit=20`), для админки разрешён offset.
- **Errors:** RFC 7807 Problem+JSON.
  ```json
  {
    "type": "https://avto05.ru/errors/validation",
    "title": "Validation failed",
    "status": 422,
    "detail": "field 'price' must be > 0",
    "errors": [{ "path": "price", "code": "min", "message": "..." }]
  }
  ```

## Аутентификация

Регистрация — только email + пароль с ручным вводом. OAuth не используется (см. `docs/AUTH_AND_VERIFICATION.md`).

| Method | Path                    | Описание                                                                                  |
| ------ | ----------------------- | ----------------------------------------------------------------------------------------- |
| GET    | `/auth/captcha`         | Выдаёт пазл: `{ id, background, piece, width, height, pieceWidth, expiresIn }`.           |
| POST   | `/auth/captcha/verify`  | Body: `{ id, x }`, одна попытка на пазл. → `{ token, expiresIn }` (пропуск на 5 мин).     |
| POST   | `/auth/register`        | Body: `{ email, password, captchaToken }`. → `{ userId }`. Шлёт письмо для подтверждения. |
| POST   | `/auth/login`           | Body: `{ email, password, captchaToken }`. → `{ accessToken, refreshToken, user }`.       |
| POST   | `/auth/email/verify`    | Body: `{ token }`. Подтверждение email по ссылке из письма.                               |
| POST   | `/auth/email/resend`    | Body: `{ email, captchaToken }`. Повторная отправка письма с подтверждением.              |
| POST   | `/auth/email/resend-me` | JWT. Повторная отправка письма текущему пользователю (кнопка в кабинете, без капчи).      |
| POST   | `/auth/password/forgot` | Body: `{ email, captchaToken }`. Шлёт письмо со сбросом.                                  |
| POST   | `/auth/password/reset`  | Body: `{ token, newPassword }`.                                                           |
| POST   | `/auth/password/change` | Body: `{ currentPassword, newPassword }` (требуется auth).                                |
| POST   | `/auth/refresh`         | Body: `{ refreshToken }`. Ротация.                                                        |
| POST   | `/auth/logout`          | Инвалидирует refresh.                                                                     |
| GET    | `/auth/me`              | Текущий пользователь.                                                                     |

Капча своя, серверная: API рисует пазл и хранит правильное положение фрагмента у себя, клиенту оно не передаётся. `captchaToken` в register, login, email/resend и password/forgot — одноразовый пропуск из `/auth/captcha/verify`: живёт 5 минут и гасится первым же запросом. Ошибки проверки: `400` с `code` `captcha_invalid` или `captcha_expired`; `429` с `code` `captcha_locked` или `rate_limited`, полем `retryAfter` (секунды) и заголовком `Retry-After`.

[contract-change] Поле `captchaValue` удалено из auth-запросов: клиент проходит `/auth/captcha/verify` и отправляет полученный `captchaToken`. Решение владельца проекта (серверная капча), 2026-09-28.

## Верификация телефона (контактный для объявлений)

| Method | Path                          | Описание                                                                                                                                                                    |
| ------ | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/verification/phone/status`  | JWT. → `{ verified: boolean }`. Есть ли у пользователя подтверждённый телефон.                                                                                              |
| POST   | `/verification/phone/start`   | Body: `{ phone, listingId? }`. → `{ requestId, channel: 'whatsapp', maskedTarget, resendAvailableInSec, fallbackAvailable: 'email' }`. Шлёт код в WhatsApp через Green API. |
| POST   | `/verification/phone/confirm` | Body: `{ requestId, code }`. При успехе номер добавляется в `user.verifiedPhones`.                                                                                          |
| POST   | `/verification/phone/resend`  | Body: `{ requestId, useEmailFallback?: boolean }`.                                                                                                                          |
| GET    | `/me/verified-phones`         | Список верифицированных телефонов.                                                                                                                                          |
| DELETE | `/me/verified-phones/:id`     | Удалить номер.                                                                                                                                                              |

**Web:** refresh в HttpOnly+Secure+SameSite=Lax cookie. Access — в памяти.
**Mobile:** оба токена — в Keychain / EncryptedSharedPreferences.

## Каталог

| Method | Path                                   | Описание                                                                  |
| ------ | -------------------------------------- | ------------------------------------------------------------------------- |
| GET    | `/catalog/brands?regionIso=RU-DA`      | Список брендов. ETag, кеш 1ч. Для Дагестана китайские марки идут первыми. |
| GET    | `/catalog/brands/:brandId/models`      | Модели бренда.                                                            |
| GET    | `/catalog/models/:modelId/generations` | Поколения.                                                                |
| GET    | `/catalog/regions`                     | Регионы.                                                                  |
| GET    | `/catalog/regions/:regionId/cities`    | Города.                                                                   |
| GET    | `/catalog/cities/nearest?lat=&lng=`    | Ближайший город по координатам (haversine, кеш 1ч).                       |
| GET    | `/catalog/categories`                  | Плоский список активных категорий (устар., использовать `/categories`).   |

## Categories (track-P, Phase 3)

Публичные endpoints дерева категорий и JSON-схемы динамических атрибутов
объявления. Foundation (модель `Category`) заложен в `0001_init`; в Phase 3
добавлены только endpoints и validators — см. `docs/DATABASE.md` → «Categories».

| Method | Path                       | Описание                                                                                                                                      |
| ------ | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/categories`              | Дерево категорий (с `children`). Query: `?includeInactive=true` — вернуть и `isActive=false` (ограничение доступа — задача Phase 4 admin UI). |
| GET    | `/categories/:slug`        | Детали категории включая `attributesSchema` (JSON Schema).                                                                                    |
| GET    | `/categories/:slug/schema` | Только JSON Schema атрибутов для динамической формы объявления. → `{ slug, schema }`.                                                         |

**Схема атрибутов** — упрощённый JSON Schema draft-07:
`{ type: "object", properties: { <name>: { type, title?, description?, enum?, minimum?, maximum?, minLength?, maxLength?, pattern?, default? } }, required?: string[] }`.
Поддерживаемые типы свойств: `string`, `number`, `integer`, `boolean`. Если
атрибуты ещё не описаны — возвращается `{ type: "object", properties: {} }`
(клиент рендерит пустую форму, `Listing.attributes = {}` валидна).

Все ответы публичные, `Cache-Control: public, max-age=300, stale-while-revalidate=3600`, `ETag` поддерживает `If-None-Match` → 304.

## Объявления

| Method | Path                              | Описание                                                                                                                                                                                                                                                                                                     |
| ------ | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| GET    | `/listings`                       | Поиск + фильтры. Параметры: `q, brandId, modelId, generationId, yearFrom, yearTo, priceFrom, priceTo, mileageFrom, mileageTo, engineVolumeFrom, engineVolumeTo, enginePowerFrom, enginePowerTo, transmission[], fuelType[], drive[], bodyType[], regionId, cityId, radiusKm, lat, lng, sort, cursor, limit`. |
| GET    | `/listings/:id`                   | Карточка по `id` или `shortId`. Инкрементит views.                                                                                                                                                                                                                                                           |
| POST   | `/listings`                       | Создать черновик. Если передан `vin`, активный дубль возвращает 409 `duplicate_vin`.                                                                                                                                                                                                                         |
| PATCH  | `/listings/:id`                   | Обновить.                                                                                                                                                                                                                                                                                                    |
| POST   | `/listings/:id/submit`            | Отправить на публикацию. Требуется подтверждённый email; телефон не обязателен.                                                                                                                                                                                                                              |
| POST   | `/listings/:id/archive`           | В архив.                                                                                                                                                                                                                                                                                                     |
| POST   | `/listings/:id/sold`              | Пометить «Продано».                                                                                                                                                                                                                                                                                          |
| DELETE | `/listings/:id`                   | Удалить (soft).                                                                                                                                                                                                                                                                                              |
| POST   | `/listings/:id/photos/upload`     | Multipart `image`. Прямая загрузка через API (web-форма): сервер кладёт объект в S3 и создаёт `ListingPhoto`.                                                                                                                                                                                                |
| POST   | `/listings/:id/photos/upload-url` | Pre-signed URL. → `{ uploadUrl, fileKey, expiresAt }`.                                                                                                                                                                                                                                                       |
| POST   | `/listings/:id/photos`            | Подтвердить загрузку. Body: `{ fileKey, sortOrder }`.                                                                                                                                                                                                                                                        |
| DELETE | `/listings/:id/photos/:photoId`   | Удалить фото.                                                                                                                                                                                                                                                                                                |
| POST   | `/listings/:id/photos/reorder`    | Body: `{ orderedIds: [] }`.                                                                                                                                                                                                                                                                                  |
| POST   | `/listings/:id/apply-credit`      | Применить бонусный ТОП/Срочно. Body: `{ type: 'TOP' \| 'URGENT' }`. Списывает 1 кредит владельца. Применение независимо: не отменяет другие активные продвижения, повторное применение того же типа продлевает срок.                                                                                         | Тариф с `features.kind=URGENT` включает платное «Срочно» (см. `promotions` в листинге). |
| POST   | `/listings/:id/report`            | Жалоба. Body: `{ reason, comment? }`.                                                                                                                                                                                                                                                                        |
| GET    | `/listings/:id/similar`           | Похожие.                                                                                                                                                                                                                                                                                                     |
| GET    | `/listings/:id/price-history`     | История цены.                                                                                                                                                                                                                                                                                                |
| POST   | `/listings/:id/contact-reveal`    | Публично. → `{ phone, phoneFormatted, source, verified, revealedAt }`. Приоритет — телефон объявления (`LISTING_PHONE`/`VERIFIED_PHONE`), затем контакт активного дилера. Без номера — `404 contact_phone_missing`. Каждый успешный вызов инкрементит `contactsCount`.                                       |

> [contract-change 2026-10-31] `ListingDto` и `ListingListItem` вместо
> `promotionType`/`promotedUntil` отдают `promotions: Array<{ type, until }>`
> (только активные на момент ответа; сортировка — по весу продвижения).
> `POST /listings/:id/apply-credit` применяет тип независимо: «Срочно» и «ТОП»
> сосуществуют, повторное применение продлевает срок. Payload очереди
> `listing.promotion-changed` — `{ listingId, promotions[], reason, action? }`.

> [contract-change 2026-10-31] В `ListingDto`, `POST /listings` и
> `PATCH /listings/:id` добавлено необязательное поле `address` (`String?`,
> ≤200 символов, свободный текст) — адрес или ориентир для карты на карточке
> объявления. `ListingListItem` его не отдаёт; карта строится на клиенте по
> адресу/городу (геокодера в API нет), координаты `lat`/`lng` по-прежнему
> принимаются, если их передаёт клиент.

> [contract-change 2026-12-03] **Телефон в объявлении стал необязательным.**
> `POST /listings/:id/submit` больше не требует подтверждённого номера — снят
> `RequireVerifiedPhoneGuard` (подтверждённый email по-прежнему обязателен).
> В `POST /listings` и `PATCH /listings/:id` добавлено необязательное поле
> `contactPhone` (любой человеческий формат, API нормализует в E.164; пустая
> строка/`null` = номера нет). В `ListingDto` добавлены `hasContactPhone:
boolean` и `contactPhoneVerified: boolean`; сам номер в DTO **не отдаётся**,
> кроме владельца и модераторов (для формы редактирования) — покупателю он
> приходит только через `POST /listings/:id/contact-reveal`, где появилось поле
> `verified: boolean` и новый `source = LISTING_PHONE`. Если номера нет вовсе,
> reveal отвечает `404` с `code: "contact_phone_missing"` — карточка в этом
> случае показывает только кнопку «Написать продавцу».
> `requiresPhoneVerification` в ответе submit оставлен для обратной
> совместимости и всегда `false`.
>
> `POST /conversations/start` тоже перестал требовать телефон (чат — основной
> канал контакта для объявлений без номера); подтверждённый email обязателен.
> `GET /me/verified-phones` и `DELETE /me/verified-phones/:id` реализованы —
> форма объявления подставляет подтверждённый номер в необязательное поле.

## Поиск (отдельно)

| Method | Path                                                           |
| ------ | -------------------------------------------------------------- |
| GET    | `/search/suggest?q=...` — автокомплит брендов/моделей/городов. |
| GET    | `/search/saved` — сохранённые поиски.                          |
| POST   | `/search/saved` — сохранить.                                   |
| DELETE | `/search/saved/:id`                                            |

## Избранное

| Method | Path                       |
| ------ | -------------------------- |
| GET    | `/me/favorites`            |
| POST   | `/me/favorites/:listingId` |
| DELETE | `/me/favorites/:listingId` |

## Чат

REST для CRUD, WebSocket для real-time.

| Method | Path                                                                                |
| ------ | ----------------------------------------------------------------------------------- |
| GET    | `/conversations`                                                                    |
| GET    | `/conversations/:id`                                                                |
| GET    | `/conversations/:id/messages?cursor=...`                                            |
| POST   | `/conversations/:id/messages` Body: `{ body, attachmentUrls? }`                     |
| POST   | `/conversations/:id/read`                                                           |
| POST   | `/conversations/start` Body: `{ listingId }` (создаёт или возвращает существующую). |

**WebSocket:** `wss://api.avto05.ru/ws` (Socket.IO).

- `auth` middleware: JWT в `query.token` или `auth.token`.
- Rooms: `user:<id>`, `conversation:<id>`.
- События:
  - server → client: `message:new`, `message:read`, `conversation:updated`, `notification`, `listing:status-changed`
  - client → server: `conversation:join`, `conversation:leave`, `typing`

## Профиль

| Method | Path                                                                              |
| ------ | --------------------------------------------------------------------------------- |
| GET    | `/me`                                                                             |
| PATCH  | `/me`                                                                             |
| POST   | `/me/avatar/upload-url`                                                           |
| POST   | `/me/verification` — подача документов на верификацию.                            |
| GET    | `/me/listings`                                                                    |
| GET    | `/me/notifications`                                                               |
| POST   | `/me/notifications/read-all`                                                      |
| GET    | `/me/notification-preferences`                                                    |
| PATCH  | `/me/notification-preferences`                                                    |
| POST   | `/me/devices` — регистрация push-токена. Body: `{ platform, token, appVersion }`. |
| DELETE | `/me/devices/:id`                                                                 |
| GET    | `/users/:id` — публичный профиль продавца.                                        |
| GET    | `/users/:id/listings`                                                             |
| GET    | `/users/:id/reviews`                                                              |
| POST   | `/users/:id/reviews` Body: `{ rating, text, conversationId }`                     |

## Биллинг

| Method | Path                                                                             |
| ------ | -------------------------------------------------------------------------------- |
| GET    | `/billing/tariffs`                                                               |
| POST   | `/billing/orders` Body: `{ tariffCode, listingId? }` → `{ orderId, paymentUrl }` |
| GET    | `/billing/orders/:id`                                                            |
| GET    | `/billing/credits` — баланс бонусов ТОП/Срочно и история начислений              |
| GET    | `/me/orders`                                                                     |
| POST   | `/billing/webhook/yookassa` (HMAC-validated, server-to-server)                   |

## Модерация (роль MODERATOR/ADMIN)

| Method | Path                                                       |
| ------ | ---------------------------------------------------------- |
| GET    | `/mod/queue?status=NEEDS_HUMAN&cursor=...`                 |
| POST   | `/mod/listings/:id/approve`                                |
| POST   | `/mod/listings/:id/reject` Body: `{ reason }`              |
| POST   | `/mod/listings/:id/request-edit` Body: `{ reason }`        |
| GET    | `/mod/reports?status=OPEN`                                 |
| POST   | `/mod/reports/:id/resolve` Body: `{ resolution, action? }` |
| POST   | `/mod/users/:id/ban` Body: `{ reason, durationDays? }`     |
| POST   | `/mod/users/:id/unban`                                     |

### Очередь модерации — реализовано как `/admin/moderation/*`

> [contract-change] Фактические пути отличаются от таблицы выше: очередь объявлений
> живёт в `/admin/moderation`, отзывы — в `/mod/reviews` (таблица сохранена как история).

| Method | Path                            | Параметры                                                  |
| ------ | ------------------------------- | ---------------------------------------------------------- |
| GET    | `/admin/moderation/queue`       | `status` (SUBMITTED/NEEDS_HUMAN), `limit` (≤100), `offset` |
| GET    | `/admin/moderation/stats`       | —                                                          |
| GET    | `/admin/moderation/:id`         | детали объявления + история модерации                      |
| POST   | `/admin/moderation/:id/approve` | Body: `{ reason? }`                                        |
| POST   | `/admin/moderation/:id/reject`  | Body: `{ reason }`                                         |

Элемент очереди содержит `fraudScore` (0..100) и `scoreSignals: [{ code, weight }]`
— расшифровку риска из `ListingScore.signals`. Порядок выдачи: `fraudScore desc NULLS LAST`,
затем `createdAt asc`. В ответе также `counts: { SUBMITTED, NEEDS_HUMAN }` для табов.

Порог риска — `fraud.scoreThreshold` (AdminConfig, по умолчанию 60): выше порога
объявление переводится в `NEEDS_HUMAN` и создаётся `FraudReport(HIGH_SCORE)`.

## Админка (роль ADMIN/SUPERADMIN)

| Method                | Path                                                                     |
| --------------------- | ------------------------------------------------------------------------ |
| GET/POST/PATCH/DELETE | `/admin/catalog/{brands,models,generations,trims}` — см. раздел ниже     |
| GET/POST/PATCH/DELETE | `/admin/regions`, `/admin/cities`                                        |
| GET/PATCH             | `/admin/moderation/config`                                               |
| GET/POST/PATCH        | `/admin/tariffs`                                                         |
| GET                   | `/admin/users?...`                                                       |
| GET                   | `/admin/promotion-credits?userId=` — баланс и история                    |
| POST                  | `/admin/promotion-credits/grant`, `/revoke`, `/grant-all`, `/revoke-all` |
| PATCH                 | `/admin/users/:id/role` (только SUPERADMIN, MFA)                         |
| GET                   | `/admin/analytics/overview`                                              |
| GET                   | `/admin/audit-log`                                                       |
| GET                   | `/admin/banners`                                                         |
| GET                   | `/admin/listings?status=&q=&limit=&offset=`                              |
| GET                   | `/admin/users?q=&status=&role=&cursor=&limit=`                           |
| POST                  | `/admin/users/:id/ban` Body: `{ reason, durationDays? }`                 |
| POST                  | `/admin/users/:id/unban`                                                 |
| PATCH                 | `/admin/users/:id/role` Body: `{ role }`                                 |
| GET                   | `/admin/reports?status=&targetType=&limit=&offset=`                      |
| POST                  | `/admin/reports/:id/resolve` Body: `{ resolution, action? }`             |

### Admin: каталог — `/admin/catalog/*` (Phase 2)

> [contract-change] 2026-11-09: заглушки B4 (отвечали 501) заменены рабочим CRUD.
> Схемы в `packages/validators/src/admin.ts` приведены к фактической схеме БД
> (`packages/db/prisma/schema.prisma`): у `Brand` — `slug` + единое `name` (полей
> `nameRu/nameEn/country` в БД нет), `Model` привязана к `brandId` (годов выпуска
> у модели в БД нет), `Generation` — к `modelId` (поля `isCurrent` нет), а
> `Trim` (комплектации) появился впервые. Родитель передаётся по `id`, а не по
> slug: slug можно менять, id — нет.

**Роли.** Чтение (`GET`) — MODERATOR/ADMIN/SUPERADMIN; создание, изменение и
удаление — только **ADMIN/SUPERADMIN**. Каждая мутация пишется в `AdminAction`
(`action = catalog.<entity>.create|update|delete`, `payload` — before/after) и
сбрасывает Redis-кеши каталога (`catalog:brands:*`, `catalog:models:*`,
`catalog:suggest:*`): публичные `GET /catalog/*` и `/search/suggest` видят
изменения сразу, а не через час.

Списки — offset-пагинация (для админки разрешена): `limit` 1..100 (по
умолчанию 50), `offset` ≥ 0. Ответ: `{ items, total, limit, offset }`.

| Method | Path                             | Query / Body                                                                                                  | Ответ                         |
| ------ | -------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| GET    | `/admin/catalog/brands`          | `q` (name/slug), `limit`, `offset`                                                                            | `AdminBrandListResponse`      |
| GET    | `/admin/catalog/brands/:id`      | —                                                                                                             | `AdminBrandItem`              |
| POST   | `/admin/catalog/brands`          | `{ slug, name, logoUrl?, popular?, sortOrder? }`; slug 1..64, `^[a-z0-9]+(-[a-z0-9]+)*$`                      | `201`, `AdminBrandItem`       |
| PATCH  | `/admin/catalog/brands/:id`      | те же поля, все опциональны                                                                                   | `AdminBrandItem`              |
| DELETE | `/admin/catalog/brands/:id`      | —                                                                                                             | `{ ok: true }`                |
| GET    | `/admin/catalog/models`          | `brandId`, `q` (name/slug), `limit`, `offset`                                                                 | `AdminModelListResponse`      |
| GET    | `/admin/catalog/models/:id`      | —                                                                                                             | `AdminModelItem`              |
| POST   | `/admin/catalog/models`          | `{ brandId, slug, name, bodyTypes }`; slug уникален в рамках бренда, `bodyTypes` — непустой массив `BodyType` | `201`, `AdminModelItem`       |
| PATCH  | `/admin/catalog/models/:id`      | те же поля, все опциональны                                                                                   | `AdminModelItem`              |
| DELETE | `/admin/catalog/models/:id`      | —                                                                                                             | `{ ok: true }`                |
| GET    | `/admin/catalog/generations`     | `modelId`, `q` (name), `limit`, `offset`                                                                      | `AdminGenerationListResponse` |
| GET    | `/admin/catalog/generations/:id` | —                                                                                                             | `AdminGenerationItem`         |
| POST   | `/admin/catalog/generations`     | `{ modelId, name, yearStart, yearEnd?, imageUrl? }`                                                           | `201`, `AdminGenerationItem`  |
| PATCH  | `/admin/catalog/generations/:id` | те же поля, все опциональны                                                                                   | `AdminGenerationItem`         |
| DELETE | `/admin/catalog/generations/:id` | —                                                                                                             | `{ ok: true }`                |
| GET    | `/admin/catalog/trims`           | `generationId`, `modelId`, `q` (name), `limit`, `offset`                                                      | `AdminTrimListResponse`       |
| POST   | `/admin/catalog/trims`           | `{ generationId, name, enginePower?, engineVolume?, fuelType, transmission, drive }`                          | `201`, `AdminTrimItem`        |
| PATCH  | `/admin/catalog/trims/:id`       | те же поля, все опциональны                                                                                   | `AdminTrimItem`               |
| DELETE | `/admin/catalog/trims/:id`       | —                                                                                                             | `{ ok: true }`                |

**Правила валидации.**

- `yearStart`/`yearEnd`: целые 1950..2027; если `yearEnd` задан, он не может быть
  меньше `yearStart` (иначе `422`, `errors[].path = "yearEnd"`).
- `engineVolume` — литры, 0.1..20; `enginePower` — л.с., целое 1..2000;
  `fuelType`/`transmission`/`drive` — из enum `FuelType`/`Transmission`/`DriveType`.
- Уникальность: `Brand.slug` — глобально; `Model.slug` — в рамках бренда;
  `Generation.name` — в рамках модели (case-insensitive); `Trim.name` — в рамках
  поколения (case-insensitive, в БД дополнительно `@@unique([generationId, name])`).

**Ошибки** (RFC 7807 Problem+JSON, поле `code`):

| HTTP | `code`                                                                            | Когда                                                  |
| ---- | --------------------------------------------------------------------------------- | ------------------------------------------------------ |
| 404  | `brand_not_found`, `model_not_found`, `generation_not_found`, `trim_not_found`    | нет записи по id                                       |
| 409  | `brand_slug_taken`                                                                | slug бренда занят                                      |
| 409  | `model_slug_taken`                                                                | slug модели занят в этом бренде                        |
| 409  | `generation_name_taken`                                                           | поколение с таким названием уже есть у модели          |
| 409  | `trim_name_taken`                                                                 | комплектация с таким названием уже есть у поколения    |
| 409  | `brand_has_models` / `brand_has_listings` / `brand_has_part_compat`               | нельзя удалить бренд с зависимостями                   |
| 409  | `model_has_generations` / `model_has_listings` / `model_has_part_compat`          | нельзя удалить модель с зависимостями                  |
| 409  | `generation_has_trims` / `generation_has_listings` / `generation_has_part_compat` | нельзя удалить поколение с зависимостями               |
| 409  | `trim_has_listings`                                                               | нельзя удалить комплектацию, привязанную к объявлениям |
| 422  | `validation`                                                                      | не прошла Zod-схема (`errors[]`)                       |
| 403  | `forbidden`                                                                       | роль ниже ADMIN для записи                             |

**UI админки:** `/catalog` → `/catalog/:brandId` → `/catalog/:brandId/:modelId` →
`/catalog/:brandId/:modelId/generations/:generationId` (бренды → модели → поколения →
комплектации, server actions + apiFetch, пункт «Каталог» виден только ADMIN/SUPERADMIN).

> [contract-change] `GET /admin/listings` — новый эндпоинт (2026-10-25) для админки:
> все статусы (в отличие от публичного `/listings` — только PUBLISHED), поиск по
> заголовку/номеру/email автора. Ответ: `{ items, total, limit, offset, counts }`,
> где `counts` — число объявлений по каждому статусу (для табов). Роли: MODERATOR/ADMIN/SUPERADMIN.

> [contract-change] Жалобы пользователей (2026-10-25): `POST /v1/reports`
> (`CreateReportRequest`: `targetType`, `targetId`, `reason`, `comment?`) принимает
> жалобы на LISTING/USER/REVIEW. Повторная открытая жалоба от того же пользователя — 409.
> Админская очередь `GET /admin/reports` возвращает `{ items, total, counts }`,
> resolve `action`: `NONE` (жалоба отклонена), `WARN`, `HIDE_LISTING`
> (PUBLISHED → REPORTED → REJECTED, с удалением из поиска), `BAN_USER`
> (бан автора + отзыв refresh-токенов).
>
> **Автоскрытие по массовым жалобам** (поведение, не контракт): после создания жалобы
> на LISTING сервер считает уникальных «не новых» жалобщиков за окно и при достижении
> порога переводит объявление PUBLISHED → REPORTED (с записью в `ListingHistory`,
> `actorId = null`, reason `auto-hide: N жалоб за Hч`) и убирает его из поиска.
> Параметры — AdminConfig: `moderation.autoHideReportsThreshold` (по умолчанию 5,
> `0` — выключено), `moderation.autoHideWindowHours` (24),
> `moderation.autoHideMinAccountAgeHours` (24, анти-абьюз свежими аккаунтами).
> Если модератор отклоняет (`NONE`) все открытые жалобы и объявление скрыто именно
> автоскрытием, оно возвращается в PUBLISHED; ручное скрытие модератором так не
> отменяется.

> [contract-change] `PATCH /admin/users/:id/role` (2026-10-25): **SUPERADMIN + MFA**.
> Доступ только роли SUPERADMIN; в заголовке обязателен `x-mfa-code` — текущий
> TOTP-код (6 цифр) или резервный код `XXXX-XXXX` из настроенного второго фактора.
> Ошибки: `403 mfa_setup_required` (у актора не включена MFA), `403 mfa_required`
> (код не передан), `403 mfa_invalid` (неверный/уже использованный код; попытки
> ограничены rate-limit'ом `mfa`). Нельзя менять себе роль, снять последнего ADMIN
> и последнего SUPERADMIN. Смена роли отзывает refresh-токены пользователя и
> пишется в `AdminAction`. Демо-суперадмин в seed: `superadmin@avto05.ru`
> (MFA нужно включить самостоятельно в админке → «Безопасность»).
>
> [contract-change] MFA (TOTP), 2026-10-25:
>
> - `GET /v1/me/mfa` → `{ enabled, enabledAt, recoveryCodesLeft }`.
> - `POST /v1/me/mfa/setup` (JWT) → `{ secret, otpauthUrl }`; перегенерирует
>   незавершённый секрет, при включённой MFA — `409 mfa_already_enabled`.
> - `POST /v1/me/mfa/enable` Body `{ code: 6 цифр }` → `{ recoveryCodes: string[] }`
>   (10 кодов, показываются один раз). Неверный код — `400 mfa_invalid`.
> - `POST /v1/me/mfa/disable` Body `{ password, code }` — код TOTP или резервный;
>   неверный пароль — `401`, неверный код — `400 mfa_invalid`.
> - Секрет хранится зашифрованным (`MFA_SECRET_KEY`, AES-256-GCM), резервные коды —
>   sha256-хешами, `mfaLastStep` запрещает повторное использование TOTP-кода.
> - Ограничение попыток: scope `mfa` (10/5 мин на пользователя, `AUTH_MFA_LIMIT` — на IP).

> [contract-change] `/admin/users/*` (2026-10-25): список пользователей с поиском и
> фильтрами (`q`, `status`, `role`, курсор), бан/разбан. Бан ставит `UserStatus.BANNED`
> и отзывает все refresh-токены пользователя; действие пишется в `AdminAction`.
> Ответ списка: `{ items, page, counts }`. Смена роли — см. блок выше
> (`PATCH /admin/users/:id/role`, только SUPERADMIN до появления MFA).

## Загрузка медиа

Алгоритм:

1. Web → `POST /listings/:id/photos/upload` (multipart) либо мобильный клиент → `POST /listings/:id/photos/upload-url` → `{ uploadUrl, fileKey, fields }`.
2. Клиент → `PUT uploadUrl` напрямую в S3/MinIO.
3. Клиент → `POST /listings/:id/photos` с `fileKey`.
4. Worker подхватывает, обрабатывает (ресайз, AVIF, blur плейтс, pHash), обновляет запись.

Лимиты: фото ≤ 12 МБ, ≤ 30 шт на объявление, форматы JPEG/PNG/HEIC/WebP. Видео не в MVP.

## VIN — декодирование и распознавание

| Method | Path                   | Описание                                                                            |
| ------ | ---------------------- | ----------------------------------------------------------------------------------- |
| GET    | `/vin/:vin/decode`     | WMI + NHTSA enrichment по VIN (track-O1).                                           |
| GET    | `/vehicle/report/:vin` | Aggregator: VIN-decode + платный report (track-O6). Public, throttle 10/мин.        |
| POST   | `/vin/recognize`       | **track-O5**. OCR-распознавание VIN с фотографии шильдика. Public, throttle 30/мин. |

### `POST /v1/vin/recognize` (track-O5)

`multipart/form-data`, единственное поле `image`:

| Поле    | Тип  | Лимиты                                             |
| ------- | ---- | -------------------------------------------------- |
| `image` | File | `image/jpeg`, `image/png`, `image/webp`; до 10 MiB |

**Ответ `200`/`201`** (Zod-схема `VinOcrRecognizeResponse`):

```json
{
  "candidates": [{ "vin": "1HGCM82633A004352", "confidence": 0.92, "valid": true }],
  "cached": false
}
```

`candidates` отсортированы: сначала прошедшие ISO 3779 чек-цифру (`valid: true`), затем остальные. `cached: true` означает, что Redis-кэш `vin-ocr:<sha256(image)>` (TTL = `VIN_OCR_CACHE_TTL_SEC`, default 1ч) вернул прежний результат — OCR не запускался.

**Ошибки:**

| Код | Условие                                       |
| --- | --------------------------------------------- |
| 400 | Не multipart / нет поля `image` / пустой файл |
| 413 | Файл больше 10 MiB                            |
| 415 | MIME не из списка разрешённых                 |
| 429 | Превышен throttle 30 rpm                      |

Подробности pipeline и ENV (`VIN_OCR_LANG`, `VIN_OCR_CACHE_TTL_SEC`) — см. `apps/api/src/modules/vin-ocr/README.md`.

## Контракты — Zod в `packages/validators`

Каждый эндпоинт имеет Zod-схему `Request` и `Response`. NestJS controller использует Zod через адаптер (`nestjs-zod`), фронт импортирует те же схемы. Это и есть единая правда контракта (а OpenAPI генерится автоматически из неё).

## Rate limits (per user / per IP)

Пороги читаются из env (полная таблица и имена переменных — `apps/api/README.md`,
раздел «Rate limits из env»); ниже — прод-дефолты. В `NODE_ENV=development`
дефолты в 10 раз выше, чтобы e2e и ручные прогоны не упирались в лимиты;
явно заданная переменная окружения перекрывает и прод-, и dev-дефолт. Окна
(TTL) фиксированы в коде — их изменение считается изменением контракта.

- `/auth/register`, `/auth/login`, `/auth/password/forgot`: 5/час per IP, 20/день per email
- `/verification/phone/start`: 1/мин, 5/час, 10/день per (userId, phone)
- `/listings` POST: 30/день per user
- `/listings/:id/submit`: 5/час per user
- `/listings/:id/contact-reveal`: 30/час per IP
- `/users/:id/reviews` POST: 5/час per user; `/reviews/:id/reply`: 30/час per user
- `/report/*`: 10/мин per IP; `/vehicle/report/:vin`: 10/мин; `/gibdd/*`: 30/мин
- `/conversations/:id/messages`: 60/мин per user
- остальное: 600/мин per user

## Backwards compatibility для мобилок

- Не удаляем поля в `v1` ответах.
- Новые поля — опциональные.
- Новые обязательные поля — только в `/v2`.
- Сервер уведомляет клиент о deprecation через `Sunset: <RFC1123>` header.
- Минимальная поддерживаемая версия мобильного приложения хранится в `/system/min-app-version` — ниже неё клиент показывает экран «Обновите приложение».

## [track-W11] Parts foundation — контракты (реализация в W12)

Контракт расширяет существующий `/v1/listings`, не ломает старый. Подробности — `docs/PARTS-PLAN.md` §4. **Реализация — трек W12**, в W11 фиксируем только контракты.

### Новые поля в листинге

`Listing` получает опциональные поля: `kind` (default `VEHICLE`), `partCondition`, `partOriginality`, `partNumber`, `partBrand`, `partCategorySlug`, `compatibleVehicles[]`. См. `docs/DATABASE.md` секцию W11.

### POST /v1/listings (расширение)

Тело запроса принимает дополнительный дискриминатор `kind`:

- `kind=VEHICLE` (default) — без изменений, обратно совместимо.
- `kind=PART | WHEEL` — обязательны:
  - `partCategorySlug: string` (формат `parts/<segment>(/<segment>)*`)
  - `partCondition: PartCondition`
  - `compatibleVehicles: PartCompatibility[]` — `≥1` для `PART`, опционально для `WHEEL`
  - опционально: `partOriginality`, `partNumber` (нормализуется к uppercase без пробелов/дефисов, ≤40), `partBrand` (≤64), `attributes` (валидируется по `Category.attributesSchema`)

Схема: `partListingCreateSchema` в `@avto05/validators`.

### GET /v1/listings (расширение фильтров)

Новые query-параметры:

- `kind=VEHICLE|PART|WHEEL`
- `partCategorySlug=<slug>`
- `partCondition=NEW|USED|REFURBISHED|FOR_REPAIR`
- `partOriginality=OEM|ORIGINAL|AFTERMARKET|UNKNOWN`
- `partNumber=<нормализованный>`
- `partBrand=<строка>`
- `compatibleBrandId=<id>` / `compatibleModelId=<id>` — фильтрация через `ListingPartCompat`

Старые фильтры авто (`brandId`, `modelId`, `year`) применяются только при `kind=VEHICLE` (или отсутствует — backwards compat).

### GET /v1/parts/vehicle-by-vin/:vin

Использует существующий VIN-декодер (трек O1) и возвращает `{ brandId, modelId, generationId, year }` для предзаполнения формы совместимости.

### Контракт совместимости

```
PartCompatibility = {
  brandId: string;
  modelId?: string;
  generationId?: string;
  yearFrom?: number;   // 1900..2100
  yearTo?: number;     // ≥ yearFrom
}
```

### Заявки на покупку (V2)

`POST /v1/part-requests`, `GET /v1/part-requests?...`, `POST /v1/part-requests/:id/offers` — выносится на трек W16, в W11 не реализуется.

## [track-W12] Parts API — реализация

Реализация контрактов из секции [track-W11]. Все эндпоинты back-compat: существующие авто-объявления и фильтры работают без изменений.

### POST /v1/listings — дискриминатор `kind`

Контроллер диспетчеризует по полю `kind` в теле:

- `kind` отсутствует или `VEHICLE` — schema `CreateListingRequest`, путь `ListingsService.createDraft` (старое поведение).
- `kind=PART | WHEEL` — schema `partListingCreateSchema` (W11), путь `ListingsService.createPartDraft`.

Пример запроса (PART):

```json
POST /v1/listings
{
  "kind": "PART",
  "categoryId": "<id>",
  "partCategorySlug": "parts/brakes",
  "partCondition": "USED",
  "partOriginality": "AFTERMARKET",
  "partNumber": "34116858652",
  "partBrand": "Brembo",
  "title": "Тормозные колодки BMW X5",
  "description": "Снято с авто, в хорошем состоянии.",
  "price": "5000",
  "currency": "RUB",
  "regionId": "<id>",
  "cityId": "<id>",
  "compatibleVehicles": [
    { "brandId": "<bmw-id>", "modelId": "<x5-id>" }
  ],
  "attributes": { "condition": "USED", "originality": "AFTERMARKET" }
}
```

Ответ — `ListingDto` со scalar-полями запчасти и массивом `compatibleVehicles[]` из `ListingPartCompat`.

Валидации:

- `partCategorySlug` должен ссылаться на существующую `Category` с slug, начинающимся с `parts/`. Иначе `404 PARTS_CATEGORY_NOT_FOUND`.
- `attributes` валидируются через `validatePartAttributesAgainstSchema()` против `Category.attributesSchema`. Невалидные → `422 Validation failed` с массивом `errors[]` (`path: attributes.<field>`, `code: invalid_attribute`).
- Каждая запись в `compatibleVehicles`: `brandId` обязателен и существует; `modelId`, если указан, принадлежит `brandId`; `generationId`, если указан, принадлежит `modelId`. Иначе `404`/`409`.
- `partNumber` нормализуется через `normalizePartNumber()` (uppercase, без пробелов/дефисов) перед сохранением.
- Транзакция: создаются `Listing` + N `ListingPartCompat` записей (Prisma `createMany`) атомарно.

### Кэширование публичной выдачи

`GET /v1/listings` отдаёт `Cache-Control: public, max-age=0, s-maxage=10, stale-while-revalidate=30`.
API кэширует ответ на 5–10 с в Redis (ключ — все фильтры, сортировка, курсор и лимит) и
склеивает одновременные одинаковые запросы. Инвалидация — инкремент версии ключа при
создании/изменении/архивации объявления; допустима задержка выдачи до 10 с.

### GET /v1/listings — новые фильтры

Реализованы оба пути: Prisma fallback и Meilisearch.

- `kind=PART|WHEEL|VEHICLE` — точное совпадение. Без параметра — back-compat (все типы).
- `partCategorySlug=<slug>` — точное совпадение.
- `partCondition` / `partOriginality` — enum-фильтры.
- `partNumber=<value>` — точное совпадение по нормализованной форме (клиент шлёт raw, сервер нормализует через `normalizePartNumber()` в Zod-pipe).
- `partBrand=<value>` — Prisma `contains insensitive`; Meili — точное совпадение (для точечного фасета).
- `compatibleBrandId=<id>` / `compatibleModelId=<id>` — Prisma JOIN через `ListingPartCompat` (`where.partCompat = { some: { brandId, modelId } }`); Meili — массив-фасет `compatibleBrandIds`/`compatibleModelIds`.

### GET /v1/parts/vehicle-by-vin/:vin

```
GET /v1/parts/vehicle-by-vin/WBADT43452G296403
→ 200 {
    "vin": "WBADT43452G296403",
    "brandId": "<id>",
    "modelId": "<id|null>",
    "generationId": "<id|null>",
    "year": 2018,
    "source": { "brand": "wmi" | "nhtsa" | "both" }
  }
→ 404 { "code": "BRAND_NOT_IN_CATALOG" | "VIN_NOT_RESOLVED" }
→ 400 { "code": "VIN_INVALID" }  // от VinService
```

Алгоритм:

1. Декодим VIN через `VinService` (трек O1): получаем `manufacturer.name`, `model`, `year`.
2. Ищем `Brand` по имени (case-insensitive). Если нет в каталоге — `404 BRAND_NOT_IN_CATALOG`.
3. Если есть `model` из декодера — ищем `Model` по `brandId + name`. Если нет — `modelId=null`, не падаем.
4. Если есть `modelId + year` — ищем `Generation` по `yearStart ≤ year ≤ yearEnd` (или `yearEnd=null`), берём самое свежее. Если нет — `generationId=null`.

Эндпоинт публичный (`@Public()`), без auth.

### Meilisearch — фасеты для запчастей

`apps/worker/src/search/`:

- `listing-document.ts`: документ расширен полями `kind`, `partCategorySlug`, `partCondition`, `partOriginality`, `partBrand`, `partNumber`, `compatibleBrandIds: string[]`, `compatibleModelIds: string[]` (агрегация из `ListingPartCompat` через Prisma include).
- `listing-index.ts`: `LISTING_INDEX_SETTINGS.filterableAttributes` дополнен новыми полями.
- `search-reindex.processor.ts`: `LISTING_SELECT` включает `partCompat: { select: { brandId, modelId } }`.

Существующий поток реиндекса (`emitListingChanged` → BullMQ `listing.promotion-changed` → worker) работает без изменений: те же payload и jobId.

### Back-compat

- Существующие e2e и unit-тесты `listings.*` зелёные без правок (340/340 в apps/api, 36/36 в apps/worker).
- `POST /v1/listings` без `kind` → `kind=VEHICLE` по умолчанию (Prisma).
- `GET /v1/listings` без part-фильтров → выдача всех типов (как до W12). Старые клиенты, не знающие о `kind`, видят и авто, и запчасти — но они и не фильтруют, так что это согласовано с продуктовым решением (см. `PARTS-PLAN.md` §5.1, переключатель `Авто|Запчасти` в шапке).
- `ListingDto` дополнен полями `kind` (default `VEHICLE`), `partCondition?`, `partOriginality?`, `partNumber?`, `partBrand?`, `partCategorySlug?`, `compatibleVehicles?` — все nullable/optional. Старые клиенты их просто игнорируют.

## [track-W14] Dealer type & Dismantlers

Управление типом дилерского профиля и публичный листинг разборок. Поле
`DealerProfile.type: DealerType` уже добавлено в W11 (миграция
`20260511101033_w11_parts_foundation`); W14 добавляет API и UI.

### Enum `DealerType`

`DEALERSHIP | DISMANTLING | PARTS_SHOP | SERVICE_STATION`. В W14 SERVICE_STATION
не доступен для self-assign дилером (V2-only, см. `PARTS-PLAN.md` §6); admin
видит и фильтрует все четыре варианта.

### `GET /v1/me/dealer-profile`

Auth required. Возвращает приватный профиль текущего пользователя:

```json
{ "type": "DEALERSHIP", "companyName": "...", "status": "ACTIVE" }
```

`404 dealer_profile_not_found` — если у пользователя нет `DealerProfile`.

### `PATCH /v1/me/dealer-profile`

Auth required. Только владелец `DealerProfile`. Body:

```json
{ "type": "DISMANTLING" }
```

- Допустимые значения: `DEALERSHIP | DISMANTLING | PARTS_SHOP`.
- `SERVICE_STATION` → `400 dealer_type_not_self_assignable` (V2).
- Не-дилер → `403 dealer_profile_required`.
- Невалидный тип → `422 validation`.

Response: `{ "type": "DISMANTLING" }`.

### `GET /v1/dealers`

Public. Query: `type?`, `regionId?`, `cursor?`, `limit?` (default 20, max 100).

- Возвращает только `DealerProfile.status = ACTIVE`.
- `regionId` резолвится в `User.region` (имя региона) — фильтрует профили
  владельцев с указанным регионом.
- `listingsCount` — count активных публикаций `kind=PART` владельца.
- Пагинация cursor-based по `id` desc.

```json
{
  "items": [
    {
      "userId": "...",
      "name": "Магомед",
      "avatarUrl": null,
      "type": "DISMANTLING",
      "companyName": "Авторазборка №1",
      "region": "Дагестан",
      "city": "Махачкала",
      "regionId": "...",
      "listingsCount": 12,
      "createdAt": "2026-04-10T08:00:00.000Z"
    }
  ],
  "page": { "nextCursor": null, "limit": 20 }
}
```

### `GET /v1/users/:id` — расширение (additive)

В ответ добавлено опциональное поле `dealerType: DealerType | null`. Заполнено
только если у пользователя есть `DealerProfile.status = ACTIVE`. Используется
SellerPage для отрисовки `DealerTypeBadge`. Старые клиенты игнорируют поле —
изменение back-compat.
