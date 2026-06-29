# Track G — Chat

Модуль чата покупателя и продавца по объявлению. Реализует подзадачи G1..G6.

## Что внутри

- `apps/api/src/modules/conversations/` — REST: `/conversations`, `/conversations/:id`, `/conversations/:id/messages`, `/conversations/:id/read`, `/conversations/start`, `/conversations/:id/report`.
- `apps/api/src/modules/chat/` — Socket.IO gateway на `/ws` с JWT-аутентификацией, комнатами `user:<id>`, `conversation:<id>`, событиями `message:new`, `message:read`, `conversation:updated`, `typing` (см. `docs/API.md`).
- `apps/web/src/app/messages/**` — UI чата под `/messages`.

## Бизнес-правила

- **PII (G4):** при отправке сообщения детектор `PiiDetectorService` ищет телефоны / email / @-handle. Если найдено — `message.flaggedPii = true`, маппер возвращает поле как есть. UI показывает подсказку до отправки и метку «контакты» под пузырьком сообщения.
- **Лимит подряд (G5):** конфигурируется `CHAT_MESSAGES_BEFORE_REPLY` (default 3). Считаются сообщения автора с момента последнего ответа собеседника. Превышение → 429.
- **Жалобы (G6):** `POST /conversations/:id/report` → создаёт `Report { targetType: 'CONVERSATION'|'MESSAGE', targetId, reason, comment? }`. Дубликаты по статусу OPEN/IN_REVIEW → 409.
- **Идемпотентность отправки:** клиент передаёт `clientMessageId`, сервер кэширует `messageId` в Redis на `CHAT_IDEMPOTENCY_TTL_SECONDS` (default 600).
- **Стартер диалога:** требует `RequireVerifiedPhoneGuard` (как `Listings.submit`). Нельзя начать диалог по своему объявлению или по неопубликованному.
- **Rate limit:** `POST /conversations/:id/messages` — 60/мин per user через `@nestjs/throttler`.

## ENV

```
CHAT_MESSAGES_BEFORE_REPLY=3
CHAT_IDEMPOTENCY_TTL_SECONDS=600
```

## Запуск

```bash
docker compose -f infra/compose/dev.yml --env-file .env up -d
pnpm dev
```

REST: `http://localhost:4000/v1/conversations` (Bearer).
WS: `ws://localhost:4000/ws` (Socket.IO, `auth.token` или `query.token`).

## Тесты

- `pnpm --filter @avto05/api test` — unit (PII, лимит сообщений).
- `pnpm --filter @avto05/api test:integration` — bootstrap AppModule + auth gates на endpoint'ах.

## Точки интеграции

- **H (Notifications):** ConversationsService должен публиковать событие `notification:new-message` для получателя. В этом треке заглушка через `ChatGateway.emitMessageNew(... [recipientId] ...)` — оркестратор может пристыковать NotificationsService через EventEmitter2 без изменений API.
- **I (Reviews):** `Review.conversationId` → проверка по `Conversation.id` уже консистентна; никаких хаков не нужно.
- **K (Anti-fraud):** `Message.flaggedPii = true` — стабильный сигнал для скоринга. (Раньше использовался `systemType = 'CONTACT_SHARED'` — workaround снят в Phase 2.5.)
