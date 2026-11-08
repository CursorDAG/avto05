# CHANGELOG-track-H — Notifications

## 2026-11-08

### H3.1: Web Push — рабочий шифрованный payload (VAPID + web-push)

- Провайдер `apps/worker/src/services/providers/webpush.ts` переписан на `web-push@^3.6.7` (+ `@types/web-push`): `setVapidDetails` из env, `sendNotification(subscription, JSON {title, body, url})`, шифрование RFC 8291 и VAPID-JWT RFC 8292 — библиотекой. Пустой payload и ручной ES256-JWT удалены.
- 404/410 от push-сервиса → `SubscriptionGoneError`; `push.processor` удаляет device через `deleteMany` (идемпотентно при параллельных job'ах). Прочие ошибки пробрасываются в BullMQ — job уходит в retry по политике очереди.
- Контракт env: канонические `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` (default `mailto:avto05@3k.su`) + legacy `WEB_PUSH_VAPID_PUBLIC` / `WEB_PUSH_VAPID_PRIVATE`. API-схема env (`apps/api/src/config/env.ts`) декларирует те же имена; `GET /v1/notifications/web-push/public-key` читает их из `AppEnv`.
- `apps/web/public/sw.js`: push-обработчик парсит JSON `{title, body, url, icon?, badge?, tag?}` с fallback-текстом; `notificationclick` открывает только same-origin путь (защита от open-redirect при кривом `meta.url`).
- Payload > 3800 байт ужимается обрезкой `body`: лимит push-сервисов — 4096 байт вместе с обвязкой RFC 8291, а `NotificationEvent.body` бывает до 2000 символов (кириллица = 2 байта/символ).
- Тесты: `webpush.spec.ts` (VAPID-конфиг, payload, 404/410, disabled-режим, truncation), `push.processor.spec.ts` (fan-out по devices, удаление протухших, ошибки, disabled), `push-config.spec.ts` (env-контракт). Прогон: `pnpm --filter @avto05/worker test` — 75/75; worker typecheck/lint; `@avto05/api` typecheck/lint/test 463/463; `@avto05/web` typecheck/lint.
- Ограничение: реальные VAPID-ключи добавляются в прод-env вручную (в репозиторий не пишутся); смена ключей инвалидирует существующие подписки — нужна повторная подписка.

## 2026-05-01

### H1: Email через UniSender Go
- Транзакционные шаблоны для notifications worker'а собираются в-runtime: events.processor рендерит `title`/`body` в HTML/text перед постановкой в `notifications.email`. `unisender.ts` провайдер инициируется по ENV (`UNISENDER_API_KEY`/`UNISENDER_GO_API_KEY`); без ключа — no-op с warn.
- Существующий `apps/api/src/modules/mailer` оставлен для системных писем (verify/reset/email-change). Транзакционные **уведомления** идут отдельным флоу через `notifications.events`.

### H2: WhatsApp-уведомления (Green API)
- Очередь `notifications.whatsapp`, concurrency=1, Redis-токенбакет `wa:notify:rate` (10/мин по умолчанию, `WHATSAPP_NOTIFY_RATE_PER_MINUTE`). Только при `verifiedPhone`. Только для `NEW_RESPONSE`, `PAYMENT_SUCCESS` (см. `CRITICAL_WHATSAPP_EVENTS`).

### H3: Web Push (VAPID)
- `apps/web/public/sw.js` — SW для приёма push-событий + клика по уведомлению.
- `POST/DELETE /me/devices` — регистрация подписок (`platform=WEB`, `token` = JSON-encoded `PushSubscription`).
- `GET /v1/notifications/web-push/public-key` — публичный endpoint для клиента (берёт `VAPID_PUBLIC_KEY`).
- Worker провайдер (`webpush.ts`) шлёт VAPID-аутентифицированный POST в endpoint подписки. На 404/410 удаляет device.
- **Ограничение:** payload-encryption минимальный (без AES128GCM body-data) — клиент использует fallback в SW (default title/body). Полная encryption — следующая итерация с `web-push` npm. Закрыто 2026-11-08, см. H3.1.

### H4: Telegram-бот
- `apps/bot-telegram` — long-polling без telegraf/grammy (нативный `fetch` + `getUpdates`).
- Привязка через `/start <CODE>`: бот вызывает `POST /v1/auth/telegram/finish` с shared secret (`TELEGRAM_BOT_BACKEND_SECRET`). Успех → `NotificationPreference.telegramChatId` заполнен, `telegram=true`.
- Worker (`telegram.processor.ts`) шлёт сообщения через Bot API. На 403 (бот заблокирован) — сбрасывает `telegramChatId`.

### H5: NotificationPreferences UI
- `apps/web/src/app/me/notification-preferences/page.tsx` + `NotificationPreferencesView.tsx`.
- Master-toggles по каналам + матрица событие × канал (EMAIL / PUSH / TELEGRAM).
- Кнопка "Подключить браузер" → SW + push subscribe → `POST /me/devices`.
- Кнопка "Подключить Telegram" → `POST /auth/telegram/start` → deep-link.

### Domain events bus
- Новая централизованная очередь `notifications.events` (`@avto05/validators` → `NOTIFICATION_QUEUES`).
- Producer-API: `NotificationProducer.publishTyped({ type, userId, title, body, meta?, dedupeKey? })`.
- Идемпотентность: `jobId = hash(payload)` или `dedupeKey`.
- Каналы (`email/whatsapp/push/telegram`) выбираются `resolveChannels()` по `NotificationPreference` + `verifiedPhone` + наличию web push device.

### Контракты (validators)
- Новый файл `packages/validators/src/notifications.ts` с `NotificationEventType`, `NOTIFICATION_QUEUES`, job-payload schemas, `DEFAULT_CHANNEL_MATRIX`, `CRITICAL_WHATSAPP_EVENTS`.
- Экспорт через `// [track-H]` блок в `packages/validators/src/index.ts`.

### Тесты
- `apps/api/test/integration/bootstrap.spec.ts` — добавлены проверки на `NotificationsService`, `NotificationQueueRegistry`, `TelegramLinkService`, `DevicesService`; auth-guards на `/me/notification-preferences` и `/me/devices`; публичность `/notifications/web-push/public-key`. Прогон: `10/10 PASS` (vitest-integration с unplugin-swc, добавлен треком G).
- `apps/api/test/notifications/routing.spec.ts` — юнит на `resolveChannels` (7 кейсов).
- `apps/api/test/notifications/legacy-adapters.spec.ts` — юнит на pure-mappers `mapChatMessageToNotification` / `mapNewReviewToNotification` / `mapBillingOutboundToNotification` (8 кейсов).

### Legacy-адаптеры (Phase 2 интеграция)
- `apps/api/src/modules/notifications/legacy-adapters.ts`:
  - `ChatNotificationListener` — `@OnEvent('chat.message.created')` (от трека G), маппит в `NEW_MESSAGE`.
  - `ReviewNotificationAdapter` — BullMQ Worker на `notification.new-review` (от трека I), маппит в `NEW_REVIEW`.
  - `BillingNotificationAdapter` — BullMQ Worker на `notification.outbound` (от трека J, kind-discriminated), маппит в `PAYMENT_SUCCESS` / `ORDER_FAILED`.
- Все три вызывают `NotificationProducer.publishTyped()` → единый фан-аут (`events.processor`) → каналы (email/whatsapp/push/telegram).
- Маппинги вынесены в pure-функции (`mapChatMessageToNotification` etc.) для тестируемости.
- Удаление этих адаптеров — Phase 2.5 [contract-change], см. `HANDOVER-track-H.md`.

### ENV
- `UNISENDER_API_KEY` — алиас для `UNISENDER_GO_API_KEY` (один из двух).
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` — Web Push.
- `TELEGRAM_BOT_TOKEN` (уже было), `TELEGRAM_BOT_USERNAME`, `TELEGRAM_BOT_BACKEND_SECRET`, `TELEGRAM_API_BASE_URL`.
- `WHATSAPP_NOTIFY_RATE_PER_MINUTE`.
