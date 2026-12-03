# Changelog · @avto05/api

## 0.9.11 — 2026-12-03

- **Телефон в объявлении стал необязательным** (`[contract-change 2026-12-03]`,
  миграция `20261203120000_listing_contact_phone`):
  - `Listing.contactPhone` (TEXT, nullable, E.164), принимается в `POST /listings`
    и `PATCH /listings/:id`. Пустая строка = «номера нет»; мусор отбивается 422
    с ошибкой на поле `contactPhone`. Существующие объявления забэкфиллшены
    подтверждённым номером автора;
  - с `POST /listings/:id/submit` снят `RequireVerifiedPhoneGuard` — публикация
    больше не требует подтверждённого телефона (email-подтверждение остаётся).
    `requiresPhoneVerification` в ответе всегда `false` (совместимость клиентов);
  - `POST /listings/:id/contact-reveal`: приоритет у номера из объявления
    (`source: LISTING_PHONE | VERIFIED_PHONE`), затем дилерский контакт; добавлено
    поле `verified`. Без номера — 404 `contact_phone_missing` (раньше в dev
    отдавался демо-номер, в prod — невнятный 404);
  - `ListingDto`: `hasContactPhone`, `contactPhoneVerified`; сам номер отдаётся
    только владельцу/модератору (`contactPhone`), покупателю — через reveal;
  - с `POST /conversations/start` снят `RequireVerifiedPhoneGuard`: объявление без
    номера достижимо только через чат.
- **`GET /me/verified-phones` и `DELETE /me/verified-phones/:id`** — реализованы
  (были описаны в `docs/API.md`, но отсутствовали). Нужны форме объявления для
  подстановки подтверждённого номера.
- Тесты: `listings.contact-reveal.spec.ts` переписан под новую логику (9 кейсов),
  `listings.mapper.spec.ts` — флаги контактов.

## 0.9.10 — 2026-11-09

- **Админский CRUD каталога** (`/admin/catalog/*`) — B4-заглушки (501) заменены рабочим API:
  - бренды/модели/поколения: список с поиском и offset-пагинацией + GET по id, POST/PATCH/DELETE;
    впервые — комплектации `Trim` (`/admin/catalog/trims`);
  - роли: чтение MODERATOR/ADMIN/SUPERADMIN, запись — ADMIN/SUPERADMIN;
  - валидация: slug бренда глобально, slug модели в рамках бренда, имя поколения в рамках
    модели, имя комплектации в рамках поколения; годы 1950..2027 и `yearEnd >= yearStart`;
    `bodyTypes` — из enum `BodyType`, `fuelType/transmission/drive` — из enum'ов;
  - удаление с зависимостями — 409 с понятным `code` (`brand_has_models`,
    `model_has_generations`, `generation_has_trims`, `*_has_listings`, `*_has_part_compat`,
    `trim_has_listings`); каскады Prisma и SetNull-обнуление ссылок объявлений не допускаются;
  - каждая мутация пишет `AdminAction` и сбрасывает Redis-кеши каталога
    (`CatalogCache.delByPattern` + сброс in-memory снапшота `/search/suggest`), поэтому
    публичные `GET /catalog/*` видят изменения сразу;
  - [contract-change] схемы `Create*Request` в `packages/validators/src/admin.ts` приведены к
    фактической схеме БД (`Brand.name`, `Model.brandId`, `Generation.modelId`, новый `Trim`),
    OpenAPI-реестр обновлён (списки, detail-GET, trims).
- Тесты: 23 unit-теста `AdminCatalogService` — создание, уникальность, запреты удаления,
  диапазон годов, гонка уникального индекса `P2002`.

## 0.9.9 — 2026-10-31

- **Адрес объявления** (миграция `20261031230000_listing_address`): необязательное
  поле `Listing.address` (TEXT, ≤200 символов). Сохраняется в `POST /listings` и
  `PATCH /listings/:id`, отдаётся в `ListingDto` как `address` (в
  `ListingListItem` не добавлен). Обязательность на submit не вводилась — адрес
  опционален, старые объявления остаются валидными.

## 0.9.8 — 2026-10-31

- **Независимые продвижения** (`[contract-change 2026-10-31]`, миграция
  `20261031224000_listing_promotions`): вместо одного поля
  `Listing.promotionType/promotedUntil` — таблица `ListingPromotion`
  (`type` + `until`). «Срочно» и «ТОП» теперь могут быть активны одновременно;
  применение одного типа не отменяет другой, повторное применение того же типа
  продлевает срок. `POST /listings/:id/apply-credit` больше не перезаписывает
  чужое продвижение (раньше второй тип затирал первый, а оба кредита списывались).
- **DTO**: `ListingDto`/`ListingListItem`/`RecentlyViewedItem` отдают
  `promotions: Array<{ type, until }>` (только активные) вместо
  `promotionType/promotedUntil`; все выборки листингов подтягивают relation.
- **События**: payload `listing.promotion-changed` — `{ listingId, promotions[], reason, action? }`.

## 0.9.7 — 2026-10-31

- **Автомобильные фильтры**: поиск принимает `generationId`, `engineVolumeFrom/To`,
  `enginePowerFrom/To`; новые фильтры выполняются через Prisma, чтобы не ждать
  переиндексации Meilisearch.
- **Сортировка**: добавлен `POWER_DESC` («Мощность: больше», null-значения в конце).
- **Карточка объявления**: DTO отдаёт `generationName`; элементы списка — `engineVolume`
  и `enginePower` для строки двигателя в карточках.
- **Поиск без Meili**: Prisma-fallback теперь учитывает свободный текст (`q`).

## 0.9.6 — 2026-10-31

- **Публикация объявлений**: VIN нормализуется и проверяется на активные дубли (409 `duplicate_vin`);
  добавлен индекс `Listing_vin_idx`.
- **Фото**: `POST /listings/:id/photos/upload` — multipart-загрузка через API, потому что
  presigned URL из контейнера подписывается на внутренний `minio:9000` и недоступен браузеру.
- **Кабинет**: `GET /verification/phone/status` и `POST /auth/email/resend-me` — статус телефона
  и повторная отправка письма без капчи для авторизованного пользователя.

## 0.9.5 — 2026-10-31

- **Почта в production**: очередь `mail` обрабатывается API даже при `WORKER_INLINE=0`.
  Раньше worker не был подписан на неё, и письма верификации/сброса пароля навсегда
  оставались в Redis — регистрация «проходила», но подтвердить email было нельзя.
- **SMTP TLS**: `SMTP_TLS_SERVERNAME` для relay по IP (сертификат `mail.3k.su`);
  в production `.env.prod` переключён на `mail.3k.su:587`.
- **Повторная регистрация** неподтверждённого email переотправляет письмо (с паузой 5 минут),
  а не молча возвращает успех.
- **Запчасти**: `condition/originality/partNumber/partBrand` из top-level полей
  подмешиваются в `attributes` перед валидацией категории — создание запчасти больше
  не падает с `condition is required`; поиск по `q` находит нормализованный артикул.
- **Марки для Дагестана**: `GET /catalog/brands?regionIso=RU-DA` ставит Changan, Chery,
  Haval, Geely и другие китайские бренды выше остальных.

## 0.9.4 — 2026-10-30

- **`PromotionCredit`** (миграция `20261030180000_promotion_credits`): бонусные
  ТОП/Срочно; новым аккаунтам при регистрации — 2 URGENT + 1 TOP.
- **`GET /billing/credits`**, **`POST /listings/:id/apply-credit`**: применение
  бонуса владельцем, атомарное списание (защита от двойного клика), обновление
  поискового индекса и кэша выдачи.
- **Админка**: `GET /admin/promotion-credits?userId=`, `POST .../grant`,
  `POST .../revoke`, `POST .../grant-all`, `POST .../revoke-all`
  (роли ADMIN/SUPERADMIN).
  Существующим аккаунтам бонусы не начислялись автоматически.

## 0.9.3 — 2026-10-30

- **`GET /catalog/cities/nearest?lat=&lng=`**: ближайший город для геолокации
  браузера. Расстояние считается haversine в Postgres, ответ кэшируется в Redis
  по сетке ~100 м на час.

## 0.9.2 — 2026-10-30

- **Поиск объявления по shortId**: `findByIdOrShortId` в listings/photos/similar
  теперь всегда ищет по `id` ИЛИ `shortId`, а не полагается на `isShortId()`.
  Исторический сид выдал `BBBBBCAL` с буквой `L`, которую валидатор запрещал,
  и карточка Kia Rio отдавала 404.

## 0.9.1 — 2026-10-30

- **Кэш публичной выдачи**: L1 в процессе + L2 в Redis (TTL 10 с, ключ —
  фильтры/сортировка/курсор/лимит), склейка одновременных одинаковых запросов.
  Инвалидация — версия ключа при create/update/archive/markSold; допустима
  задержка до 10 с.
- **Cache-Control**: публичный `GET /v1/listings` отдаёт
  `public, max-age=0, s-maxage=10, stale-while-revalidate=30`.
- **Индексы сортировок**: миграция `20261030120000_listing_sort_indexes` —
  `(status, price)`, `(status, mileage)`, `(status, year)`.
- **Меньше данных**: в списке берётся только обложка (`photos take: 1`).

## 0.9.0 — 2026-10-29

- **Платное «Срочно»**: `PromotionType.URGENT` в схеме и контрактах,
  тариф с `features.kind = "URGENT"` применяется воркером `payment-applied`
  (`promotionType=URGENT`, `promotedUntil` = now + promotionDays).
- **`promotedUntil` в `ListingListItem`**: карточки получают срок продвижения
  для таймера. Поле аддитивное, старые клиенты его игнорируют.

## 0.8.0 — 2026-10-25

- **MFA (TOTP) для смены ролей** — закрыт последний пункт контракта «SUPERADMIN + MFA»:
  - эндпоинты `/v1/me/mfa/{setup,enable,disable}` + `GET /v1/me/mfa`;
  - TOTP без внешних зависимостей (RFC 6238, SHA-1, 6 цифр, шаг 30с), окно ±1 шаг;
  - секрет шифруется AES-256-GCM ключом `MFA_SECRET_KEY`, резервные коды (10 шт.)
    хранятся sha256-хешами и одноразовые, `mfaLastStep` защищает от повторного
    использования TOTP-кода;
  - `PATCH /admin/users/:id/role` теперь требует включённую MFA у SUPERADMIN и
    заголовок `x-mfa-code`; попытки ограничены scope `mfa` (10/5 мин на актора,
    `AUTH_MFA_LIMIT` — на IP);
  - схема БД: `User.mfaSecretEnc`, `mfaEnabledAt`, `mfaRecoveryHashes`, `mfaLastStep`
    (миграция `20261025203300_mfa_totp`) — [contract-change] в docs/API.md и docs/DATABASE.md;
  - тесты: TOTP по векторам RFC 6238, сервис (включение/повтор кода/резервные коды/
    отключение), step-up на смене роли.

## 0.7.0 — 2026-10-25

- **Автоскрытие по массовым жалобам** (`ReportAutoHideService`): после жалобы на
  LISTING считается число уникальных «не новых» жалобщиков за окно; при достижении
  порога объявление переводится PUBLISHED → REPORTED, пишется `ListingHistory`
  (`actorId = null`, reason `auto-hide: N жалоб за Hч`) и удаляется из Meili.
  Анти-абьюз: уникальные авторы, только открытые жалобы, аккаунт старше
  `moderation.autoHideMinAccountAgeHours`, не автор объявления. Порог/окно —
  AdminConfig (`moderation.autoHideReportsThreshold` = 5, `0` выключает).
- **Откат автоскрытия**: если модератор отклоняет (`NONE`) все открытые жалобы и
  последний переход в REPORTED был автоскрытием — объявление возвращается в
  PUBLISHED. Ручное скрытие модератором так не отменяется.
- **Смена роли — только SUPERADMIN** (было ADMIN/SUPERADMIN): приближаем контракт
  «SUPERADMIN + MFA», MFA пока нет. Добавлена защита «нельзя снять последнего
  SUPERADMIN» (по аналогии с последним ADMIN). [contract-change] в docs/API.md.
- Тесты: +16 (auto-hide, откат, правила смены роли).

## 0.6.0 — 2026-10-25

### Лимиты из env

- Новый декоратор `RateLimit(name)` (`src/common/throttle/rate-limit.ts`) вместо
  статических `@Throttle({ default: { limit, ttl } })`. Лимит резолвится на каждый
  запрос из env (`loadEnv()`), TTL окна остаётся в коде.
- `AuthRateLimiterService` берёт IP-пороги из env (`AUTH_*`), email/day-счётчики
  остались фиксированными.
- Дефолты — прод-пороги; при `NODE_ENV !== 'production'` они в 10 раз выше,
  чтобы dev/e2e не упирались в 5/час на register/login/submit. Явно заданная
  переменная перекрывает оба дефолта.
- Новые переменные: `THROTTLE_DEFAULT_LIMIT`, `LISTING_CREATE_LIMIT`,
  `LISTING_SUBMIT_LIMIT`, `LISTING_CONTACT_REVEAL_LIMIT`, `REVIEW_CREATE_LIMIT`,
  `REVIEW_REPLY_LIMIT`, `REPORT_CREATE_LIMIT`, `CONVERSATION_MESSAGE_LIMIT`,
  `VEHICLE_REPORT_LIMIT`, `GIBDD_LIMIT`, `VIN_OCR_LIMIT`, `BILLING_LIMIT`,
  `AUTH_REGISTER_LIMIT`, `AUTH_LOGIN_LIMIT`, `AUTH_FORGOT_LIMIT`,
  `AUTH_RESEND_LIMIT`, `AUTH_EMAIL_CHANGE_LIMIT`, `AUTH_AVATAR_UPLOAD_LIMIT`,
  `AUTH_PHONE_VERIFY_LIMIT`.
- Уже объявленные `LISTING_PHOTO_PRESIGN_PER_HOUR` и `AVATAR_PRESIGN_PER_HOUR`
  теперь реально используются декораторами/лимитером (раньше были только в env).
- Прод-пороги не изменились: контракт `docs/API.md` → «Rate limits» дополнен
  ссылкой на env и недостающими строками (submit, contact-reveal, отзывы, report).

### Исправлено

- Письмо сброса пароля вело на `/auth/reset`, хотя страница живёт на `/reset`:
  ссылка из письма отдавала 404. Теперь `NEXT_PUBLIC_SITE_URL + /reset?token=...`.
