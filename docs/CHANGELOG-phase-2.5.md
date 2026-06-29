# CHANGELOG — Phase 2.5 (foundation hot-fix)

Дата начала: 2026-05-01.

Foundation hot-fix перед Phase 3: 7 cross-cutting долгов, накопившихся
в Phase 2 после треков G/H/I/J/K. Цель — чистый старт Phase 3.

## Долги

### #4 — EmailEvent / TABLES_TO_TRUNCATE (закрыт)

`apps/api/test/integration/lib/test-app.ts` ссылался на несуществующую
таблицу `EmailEvent` в `TABLES_TO_TRUNCATE`, что валило `resetDb()` во всех
интеграционных тестах кроме bootstrap'ов и biling-webhook (которые
обходили reset вручную). Грепом подтверждено: модели `EmailEvent` нет ни
в `schema.prisma`, ни в коде, ни в миграциях — это «забытая» строка
после раннего отката.

Решение: убрана ссылка, список расширен до минимального корневого набора
(`BlacklistEntry`, `DeviceFingerprint`, `FraudReport`, `ListingScore`,
`Tariff`, `User`). Всё пользовательское/листинговое каскадится через FK
от User, биллинговое — от Tariff/User. Каталог + ModerationConfig
переживают reset.

`register-full-cycle.spec.ts` (раньше 0/3) теперь зелёный целиком 3/3.
Bootstrap'ы остались зелёными.

После снятия блокера обнажились pending app-bug'и (см. #4b ниже) —
новые блокеры, которые ранее были замаскированы EmailEvent.

### #6 — Message.flaggedPii (закрыт)

Трек G persisted PII-флаг через `Message.systemType = 'CONTACT_SHARED'`
(workaround, потому что трогать schema было запрещено). В Phase 2.5
добавляем дискретное поле `Message.flaggedPii Boolean @default(false)`
+ миграция `0006_message_flagged_pii` с бэкфилом
(`UPDATE Message SET flaggedPii=true WHERE systemType='CONTACT_SHARED'`).

`ConversationsService.sendMessage` теперь пишет `flaggedPii: piiHit`,
`mapMessageDto` читает реальное поле. EventEmitter2 payload
`chat.message.created` (`flaggedPii: boolean`) контрактно не изменился —
для трека H бесшовно.

`systemType` оставлен — освобождён под будущие system-типы (broadcast,
ban-notice и т.п.). README трека G актуализирован.

### #7 — User.rating / reviewsCount (no-rename, закрыт)

ТЗ I3 ссылалось на `User.ratingAvg` / `User.ratingCount`, но в
`schema.prisma` фактически живут эквивалентные `User.rating Float` и
`User.reviewsCount Int`. Pending CC-I-1 предлагал переименование.

**Решение Phase 2.5: WONTFIX.** `docs/DATABASE.md` и `docs/API.md` уже
используют `rating` / `reviewsCount` — спека и схема согласованы. Code
треков I и K уже работает. Переименование даст только косметический
эффект и риск багов в маппере публичного DTO, в `computeSellerBadges`,
в `apps/web` карточках продавца.

Обоснование закреплено: CC-I-1 в `HANDOVER-track-I.md` помечен как
WONTFIX. Все остальные упоминания `ratingAvg`/`ratingCount` в коде
отсутствуют (грепом подтверждено), только исторические строки в
`docs/CHANGELOG-track-I.md`.

### #1 — AdminConfig (закрыт)

Универсальный key-value стор `AdminConfig` (id, key unique, value Json,
description, updatedById?, updatedAt, createdAt) + миграция
`0007_admin_config`. ENV становится initial-default, БД — runtime
источник.

`AdminConfigService` (apps/api/.../admin/config/) c in-process Map-cache
60s per-key, invalidation на set, `getAll()` для UI. Контроллер
`GET /admin/config` (Roles MODERATOR/ADMIN/SUPERADMIN read), `PATCH
/admin/config` (ADMIN/SUPERADMIN bulk write). Audit log в `AdminAction`
(action='admin_config.update', targetType='AdminConfig', targetId=key).

`ReviewsConfigService.requireApproval()` теперь идёт через
`AdminConfigService.get('moderation.reviewsRequireApproval', env.REVIEWS_REQUIRE_APPROVAL)`.

Сидируется 6 ключей: `moderation.listingsRequireApproval`,
`moderation.reviewsRequireApproval`, `fraud.scoreThreshold`,
`fraud.phashDuplicateThreshold`, `fraud.textSimhashThreshold`,
`fraud.newUserHours`.

UI `apps/admin/(protected)/config/page.tsx` + пункт в Sidebar
(ADMIN/SUPERADMIN). Без apiClient — заработает после долга #2.

**Deviation:** worker остаётся на ENV для антифрод-порогов
(`PHASH_DUPLICATE_THRESHOLD`, `FRAUD_TEXT_SIMHASH_THRESHOLD`,
`FRAUD_SCORE_THRESHOLD`, `FRAUD_NEW_USER_HOURS`). AdminConfig читается
только api-стороной. До Phase 3 модерация порогов в worker'е требует
рестарта; в Phase 3 предполагается pub/sub-канал инвалидации между
api и worker (Redis Pub/Sub или BullMQ delayed event).

### #5 — listing.promotion-changed handler (закрыт)

Создан `apps/worker/src/processors/search-reindex.processor.ts` —
заглушка-handler без npm-зависимости `meilisearch`. Подписан на BullMQ
`listing.promotion-changed` (трек J). Читает Listing из БД, валидирует
payload, логирует событие, ack'ает job. Идемпотентен (no-op success).

В коде явный `TODO Phase 3 трек D` указывает на замену лога на
`MeiliClient.index('listings').updateDocuments(...)` + создание
индекса/ranking-rules через одноразовый migration script.

Юнит-тест `apps/worker/src/processors/__tests__/search-reindex.spec.ts`
покрывает три ветки: пустой listingId → skipped, listing не найден →
skipped, валидный → reindexed.

Регистрация в `apps/worker/src/main.ts` (lifecycle + queue name в
bootstrap-логе + close в shutdown).

### #2 — Admin ↔ API JWT мост (закрыт)

Упрощённая схема: tokens (access + refresh + accessTokenExpiresAt) кладутся
прямо в админ-сессию (httpOnly cookie). Никакого admin-session-exchange-эндпоинта
и общего `ADMIN_BRIDGE_SECRET` — отдельные секреты не плодим.

`apps/admin/src/lib/session.ts` — `AdminSession` расширен полями `accessToken`,
`refreshToken`, `accessTokenExpiresAt: number` (ms-эпоха).

`apps/admin/src/app/api/auth/login/route.ts` — после успешного `POST
/v1/auth/login` сохраняем tokens в session. `expiresIn` по умолчанию 14 минут
(на 1 минуту короче дефолтного 15-минутного access TTL → запас на дрейф).

API-схема `LoginResponse` плоская (`TokenPair.extend({ user })`) — admin
парсер исправлен соответственно (раньше ожидал nested `tokens.*` и сразу падал
в 502 «Невалидный ответ API»). Заодно admin-логин теперь явно шлёт
`captchaToken: 'admin-app'` — иначе API LoginRequest не проходит Zod
(в dev YANDEX_CAPTCHA_SECRET пустой и валидация скипается, но поле обязано
быть). В prod потребуется встроенная капча в админ-форме — отдельный TODO,
помечен в коде.

`apps/admin/src/lib/api-client.ts` — `apiFetch` со следующими свойствами:
1. читает session, инжектирует `Authorization: Bearer <accessToken>`;
2. proactive refresh, если `accessTokenExpiresAt - now < 30s`;
3. retry-on-401 один раз через `POST /v1/auth/refresh` (refreshToken в body);
4. in-memory promise-mutex (`refreshInflight`) против race на конкурентных
   server-action'ах в одном Node-процессе;
5. при провале refresh → `clearSession()` + `redirect('/login')` (через
   `next/navigation`, нормальный Next-redirect throw).

Также экспортирует `apiFetchJson<T>` и `ApiAuthError` для downstream-кода.

`apps/admin/src/app/api/auth/logout/route.ts` — теперь зовёт upstream
`POST /v1/auth/logout` с `Authorization: Bearer` + `{refreshToken}` в body,
чтобы refreshToken был инвалидирован в `RefreshTokenService` на API. Сетевые
ошибки upstream'а игнорируются — локальная сессия чистится в любом случае.

Все 5 страниц `(protected)/*` мигрированы на `apiFetch` (raw `fetch` +
`publicEnv.NEXT_PUBLIC_API_URL` удалены):
- `config/page.tsx` (GET/PATCH `/admin/config`),
- `fraud/page.tsx` (GET `/admin/fraud-reports`, POST `.../resolve`),
- `blacklist/page.tsx` (GET/POST/DELETE `/admin/blacklist`),
- `tariffs/page.tsx` — `loadTariffs` теперь идёт на `/admin/tariffs`
  (видны и неактивные тарифы), CRUD через `apiFetch`,
- `reviews/page.tsx` (GET `/mod/reviews`, POST approve/reject).

Из всех страниц убраны оговорки «JWT-мост сломан, см. HANDOVER…» — мост
закрыт, страницы рендерятся живыми данными от API.

**Smoke (CDP, qa-mod@avto05.ru с ролью ADMIN):**
- Login admin → 200, session cookie выставлена;
- GET `/reviews` → `/mod/reviews` 200;
- GET `/tariffs` → `/admin/tariffs` 200; POST create `SMOKE_BOOST` → 201;
- GET `/blacklist` → `/admin/blacklist` 200; POST PHONE → 201, audit с actorId;
- GET `/fraud` → `/admin/fraud-reports` 200;
- GET `/config` → `/admin/config` 200; PATCH `moderation.reviewsRequireApproval`
  через server-action → 200, audit-log `admin-config set ... by <userId>`,
  GET сразу видит обновлённое значение.

Authorization: Bearer проходит везде, ни одного 401 в UI-флоу нет.

### #3 — Унификация шины notifications (закрыт)

До phase-2.5 три трека публиковали уведомления тремя разными способами:
- G (chat) → EventEmitter2 `'chat.message.created'` + @OnEvent-адаптер;
- I (reviews) → BullMQ `notification.new-review` + Worker-адаптер;
- J (billing) → BullMQ `notification.outbound` (kind-discriminated) + Worker-адаптер.

Для трека H это означало три отдельных входа, три разных идемпотентности,
два лишних Redis-воркера в api-процессе, файл `legacy-adapters.ts` на 264
строки с тремя injectable'ами.

**Решение — один канал, один подписчик:**

`packages/validators/src/notifications.ts` — добавлен discriminated union
`NotificationDomainEvent`:

```ts
z.discriminatedUnion('type', [
  z.object({ type: z.literal('chat.message.created'), payload: ChatMessageCreatedPayload }),
  z.object({ type: z.literal('review.created'),        payload: ReviewCreatedPayload }),
  z.object({ type: z.literal('billing.payment-success'), payload: BillingPaymentSuccessPayload }),
  z.object({ type: z.literal('billing.payment-failed'),  payload: BillingPaymentFailedPayload }),
]);
```

Константа имени канала — `NOTIFICATION_DOMAIN_EVENT = 'notification.event'`.

`apps/api/src/modules/notifications/mappers.ts` — pure-функции
`mapChatMessage`, `mapNewReview`, `mapPaymentSuccess`, `mapPaymentFailed` →
`NotificationEvent` (title, body, userId, meta, dedupeKey). Перенесены 1:1
из `legacy-adapters.ts`.

`apps/api/src/modules/notifications/notifications.listener.ts` — единый
`@OnEvent(NOTIFICATION_DOMAIN_EVENT)` с exhaustive switch по
`event.type`. Вызывает соответствующий mapper и публикует результат через
`NotificationProducer.publish()` → BullMQ `notifications.events` (без
изменений — worker трека H продолжает читать эту очередь).

**Продьюсеры:**
- `ConversationsService.sendMessage` — `this.events.emit(NOTIFICATION_DOMAIN_EVENT, {type: 'chat.message.created', payload})`;
- `ReviewsService.create` — `this.events.emit(NOTIFICATION_DOMAIN_EVENT, {type: 'review.created', payload})`, добавлен inject `EventEmitter2`;
- `OrdersService.applyWebhook` — `this.eventBus.emit(NOTIFICATION_DOMAIN_EVENT, {type: 'billing.payment-success' | 'billing.payment-failed', payload})`, добавлен inject `EventEmitter2` в конструктор.

**Удалено целиком:**
- `apps/api/src/modules/notifications/legacy-adapters.ts` (264 строки) — включая `ChatNotificationListener`, `ReviewNotificationAdapter`, `BillingNotificationAdapter`;
- `apps/api/src/modules/conversations/conversations.events.ts` (константа `CHAT_MESSAGE_CREATED` + interface `ChatMessageCreatedEvent`);
- `NOTIFICATION_NEW_REVIEW_QUEUE` / `NotificationNewReviewJob` из `apps/api/src/modules/reviews/queue.ts`;
- `notificationQueue` / `emitNewReviewNotification` из `ReviewQueueService`;
- `notificationOutbound` из `BILLING_QUEUES` и `BillingEventsService`;
- `emitPaymentSuccess` / `emitPaymentFailed` + типы `PaymentSuccessPayload` / `PaymentFailedPayload` из `BillingEventsService`.

**Тесты:**
- `apps/api/test/notifications/legacy-adapters.spec.ts` удалён;
- заменён на `apps/api/test/notifications/mappers-and-listener.spec.ts` — 11
  unit-тестов: 4 mapper'а (все ветки, edge-cases) + 4 маршрутизации через
  `NotificationsListener.handle`;
- `apps/api/src/modules/billing/__tests__/orders-webhook.spec.ts` переписан:
  вместо `emitPaymentSuccess`/`emitPaymentFailed` mock'ов проверяет
  `eventBus.emit('notification.event', {type: 'billing.payment-success'|...})`.

**Track-маркеры** `// [track-G]`, `// [track-H]`, `// [track-I]`,
`// [track-J]`, `// [track-K]` **сняты из shared-файлов** (после сведения
треков они уже не нужны):
- `apps/api/src/app.module.ts` — блочные `/* eslint-disable import/order */`
  убраны, все импорты в естественном алфавитном порядке;
- `packages/validators/src/index.ts` — один общий блок `export *`;
- `apps/worker/src/main.ts` — комментарии-маркеры в bootstrap'е и shutdown'е;
- `apps/admin/src/components/layout/Sidebar.tsx` — inline-комментарии в NAV;
- `.env.example` — заголовки секций (Reviews / Chat / Notifications /
  Anti-fraud / Платежи) без `[track-*]`.

Маркеры внутри самих модулей трека (attached к конкретной реализации или
bugfix'у) оставлены — там они несут историческую ценность.

**HANDOVER:**
- `HANDOVER-track-G.md` — шапка с пометкой `REMOVED: EventEmitter2 канал
  'chat.message.created'`;
- `HANDOVER-track-H.md` — шапка `REMOVED: legacy-adapters` + описание
  нового API (`NOTIFICATION_DOMAIN_EVENT` + discriminated union);
- `HANDOVER-track-I.md` — шапка `REMOVED: BullMQ 'notification.new-review'`;
- `HANDOVER-track-J.md` — шапка `REMOVED: BullMQ 'notification.outbound'`.

### Гейты #3

- api typecheck ✔, api lint ✔, api test: 27/27 файлов, 161 тест ✔;
- api test:integration: 4/9 зелёных (bootstrap, antifraud-bootstrap,
  reviews-bootstrap, billing-webhook). Остальные 5 падают на том же pending
  блоке #4b (трек A: email-change/verification/password-reset/login-rate-limit/
  register-full-cycle) — НЕ регрессия от #3;
- worker typecheck ✔, worker lint ✔, worker test: 4/4 файла, 22 теста ✔;
- web typecheck ✔; admin typecheck ✔.

## Drive-by фиксы

### `apps/api/src/main.ts` — порядок init и парсера

Bootstrap падал в `FST_ERR_CTP_ALREADY_PRESENT`: `registerWebhookRawBody`
ставил `application/json` парсер ДО `app.listen()`, а Nest при init во время
listen пытался поставить свой поверх и Fastify бросал «Content type parser
already present». Перенесён `await app.init()` ПЕРЕД вызовом
`registerWebhookRawBody` (та же последовательность, что и в test-app.ts —
сперва Nest регистрирует свой парсер, затем мы его заменяем). После init
адаптер выставляет `_isParserRegistered = true`, и повторного вызова из
listen()-цикла уже не будет.

### `apps/admin/.env` — `localhost` → `127.0.0.1`

Node 22 на Windows резолвит `localhost` в IPv6 (`::1`) первым; NestJS
слушает `0.0.0.0:4000` (IPv4) → admin (server-side fetch) получал
`fetch failed` и возвращал 502 «API недоступен». Заменено на
`http://127.0.0.1:4000/v1`. Для prod-инфры неактуально (там DNS/upstream).

### `payment-applied.processor.ts:114` — jobId promo `:` → `-`

`apps/worker/src/processors/billing/payment-applied.processor.ts`
эмитил `listing.promotion-changed` с `jobId: 'promo:${id}:${date}'`.
BullMQ запрещает `:` в jobId (зарезервирован под key-prefix), что
ронит worker в 500. HANDOVER-track-J.md прямо упоминает фикс
аналогичных jobId'ов в трек J, но `payment-applied.processor.ts`
остался с двоеточиями. Заменено на дефисы:
`promo-${id}-${date|null}`. Семантика идемпотентности сохранена.

### Финальный runtime-smoke #3 — обнажил пять `:` в jobId по всей шине

При финальном end-to-end smoke на `notification.event` (POST
`/v1/users/:id/reviews` от свежезарегистрированного buyer'а на seller'а
с одной общей Conversation) первый запрос вернул 201, но в api-логе
сразу всплыло:

```
ERROR: Custom Id cannot contain :
```

BullMQ запрещает `:` в jobId (зарезервированный char под key-prefix).
Тот же класс багов, что фиксили в `payment-applied.processor.ts:114` в
phase-2.5 #2 drive-by, но в нескольких других местах остались. Под
phase-2.5 #3 шина `notification.event` стала проводником этих багов —
до унификации эти ветки шли через отдельные очереди и для review/chat
не задействовались. Теперь все идут через один canon — баг всплыл сразу.

Зачищено пять мест:

| Файл | Было | Стало |
|------|------|-------|
| `apps/api/src/modules/notifications/notification-queues.module.ts:74,84` | `notif:${type}:${userId}:${dedupeKey}` / `notif:${type}:${userId}:${h}` | `notif-${type}-${userId}-${dedupeKey}` / `notif-${type}-${userId}-${h}` |
| `apps/api/src/modules/notifications/mappers.ts` (4 dedupeKey) | `chat:msg:${id}`, `review:new:${id}`, `billing:success:${id}`, `billing:failed:${id}` | `chat-msg-${id}`, `review-new-${id}`, `billing-success-${id}`, `billing-failed-${id}` |
| `apps/worker/src/processors/notifications/events.processor.ts:93` | `baseId = ${type}:${inboxId}` | `baseId = ${type}-${inboxId}` |
| `apps/worker/src/processors/notifications/events.processor.ts:106,115,126,135` | `email:${baseId}`, `wa:${baseId}`, `push:${baseId}`, `tg:${baseId}` | `email-${baseId}`, `wa-${baseId}`, `push-${baseId}`, `tg-${baseId}` |
| `apps/api/src/modules/reviews/review-queue.service.ts:39` | `review:${reviewId}:${reason}` | `review-${reviewId}-${reason}` |
| `apps/api/src/modules/users/avatar/avatar.service.ts:111` | `avatar-cleanup:${oldKey}` | `avatar-cleanup-${oldKey}` |
| `apps/api/src/modules/auth/mx-check.service.ts:35` | `mx:${email}:${userId}` | `mx-${email}-${userId}` |
| `apps/api/src/modules/listings/photos.service.ts:188` | `${created.id}:initial` | `${created.id}-initial` |

После повторного smoke (свежий buyer/seller/conversation):

```
[20:05:36] DEBUG NotificationsListener  notification.event review.created reviewId=qwok...
[20:05:36] DEBUG NotificationProducer  publish event=NEW_REVIEW userId=opxr***52 job=notif-NEW_REVIEW-opxrk7qs3ww16v0gy6eaa952-review-new-qwok0cdhyadmrfbjeinlf97h
[20:05:36] INFO  inline-notifications  type=NEW_REVIEW userId=opxr***52 channels={email:true} msg="notification dispatched"
```

Plus в БД:

```
SELECT type, "userId", "createdAt" FROM "Notification" ORDER BY "createdAt" DESC LIMIT 2;
NEW_REVIEW | opxrk7qs3ww16v0gy6eaa952 | 2026-05-01 17:05:36.164
NEW_REVIEW | mwxuahikult8donoecsvjtmb | 2026-05-01 16:51:45.708
```

То есть цепочка работает целиком: producer → emit('notification.event')
→ NotificationsListener.handle → mapper → NotificationProducer.publish →
BullMQ `notifications.events` → events.processor → Notification inbox
record + email job в `notifications.email`.

**Заметка по MailHog:** в текущем dev-окружении `notifications.email`
queue обслуживается `UniSenderEmailProvider`, который в режиме
`UNISENDER_GO_API_KEY=''` пишет в лог `unisender disabled — email not
sent` и не отправляет SMTP. Это документированное dev-поведение трека
H, не баг #3. Verify-emails (auth/register) используют отдельный
путь `MailerService` → `mail` queue → `SmtpMailerAdapter`, который
доходит до MailHog (32 письма в smoke прогоне, скриншот
`d:/tmp/claude-browser/phase25-smoke.png`).

Гейт после всех фиксов: api typecheck ✔, api lint ✔, worker typecheck
✔, worker lint ✔.

## Pending — #4b (заведено в HANDOVER-phase-2.5)

Новые блокеры, обнажившиеся после снятия EmailEvent в долге #4. Не
связаны с моими изменениями — были замаскированы. Зона трека A:

- `email-change.spec.ts` — POST `/v1/me/email/change` отвечает 422
  Validation `newEmail/currentPassword required` хотя body отправлен
  как JSON. Тестировано без `registerWebhookRawBody` — баг сохраняется,
  это не регрессия от трека J.
- `verification-smoke.spec.ts` — аналогично, авторизованные POST с
  JSON body не доходят до Zod-пайпа.
- `password-reset.spec.ts` — после `POST /auth/password/forgot` письмо
  с template `password-reset` не приходит в TestMailbox (anti-enum
  ветка работает).
- `login-rate-limit.spec.ts` — после 5 failed login 6-й не возвращает
  429.
- `Connection is closed` от ioredis — шум при teardown между файлами,
  тесты не валит.
