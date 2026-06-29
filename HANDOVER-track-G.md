# HANDOVER — Track G (Chat)

**Дата:** 2026-05-01
**Статус:** код готов, гейты по моему треку зелёные, bootstrap-integration зелёный.

## [phase-2.5 #3] REMOVED: EventEmitter2 канал `chat.message.created`

Прямой emit события `chat.message.created` из `ConversationsService` **удалён**.
Вместо него `ConversationsService.sendMessage` эмитит единое доменное событие
`notification.event` с дискриминатором `{type: 'chat.message.created', payload}`.
Единственный подписчик — `NotificationsListener` в модуле H; никаких прямых
слушателей `chat.message.created` в API больше нет.

Файлы `conversations.events.ts` (экспорт `CHAT_MESSAGE_CREATED` / interface
`ChatMessageCreatedEvent`) удалены. Контракт payload'а сохранён 1:1 в
`packages/validators/src/notifications.ts` → `ChatMessageCreatedPayload`.

## Pending [contract-change] (для общего миграционного PR после треков H/I/J)

- Добавить в `packages/db/prisma/schema.prisma`:
  ```prisma
  model Message {
    // ...
    flaggedPii Boolean @default(false)
    // ...
  }
  ```
  и обновить маппер `mapMessageDto` (`flaggedPii: m.flaggedPii`) и сервис `ConversationsService.sendMessage` (вместо `systemType = 'CONTACT_SHARED'` писать `flaggedPii = true`). Сейчас persists через `Message.systemType = 'CONTACT_SHARED'` — временное решение, согласовано с оркестратором.

## Сделано (G1–G6)

- **G1 — WebSocket gateway.** `apps/api/src/modules/chat/chat.gateway.ts` (Socket.IO, путь `/ws`). JWT в `auth.token` или `query.token`. Авто-join в комнату `user:<id>` на коннекте. `conversation:join` / `conversation:leave` / `typing` — клиент → сервер. `message:new`, `message:read`, `conversation:updated`, `typing` — сервер → клиент.
- **G2 — REST.** `apps/api/src/modules/conversations/`:
  - `GET /conversations` (cursor)
  - `GET /conversations/:id`
  - `GET /conversations/:id/messages?cursor=...&limit=...`
  - `POST /conversations/:id/messages` — Throttle 60/мин, идемпотентность через `clientMessageId`.
  - `POST /conversations/:id/read` — обновляет `readAt` сообщений собеседника, эмитит `message:read`.
  - `POST /conversations/start` — `RequireVerifiedPhoneGuard`, проверки self/PUBLISHED.
  - `POST /conversations/:id/report` — G6.
- **G3 — Web UI.** `apps/web/src/app/messages/page.tsx`, `apps/web/src/app/messages/[id]/page.tsx`, `apps/web/src/components/chat/{ConversationList, ChatView, useChatSocket}.tsx`. Real-time через Socket.IO. Пузырьки сообщений mobile-first, бренд-токены `brand-red-*`.
- **G4 — Подавление PII.** `PiiDetectorService`: телефоны (`+7`, `8(...)...`), email, `@handle`, URL. При срабатывании сохраняем `Message.systemType = 'CONTACT_SHARED'`, маппер выставляет `flaggedPii: true`. UI до отправки показывает подсказку, под пузырьком — метку «контакты».
- **G5 — Лимит сообщений до ответа.** `CHAT_MESSAGES_BEFORE_REPLY` (default `3`). Считаются мои сообщения с момента последнего сообщения собеседника. На превышение — 429 (`reply_limit_exceeded`).
- **G6 — Жалобы.** `POST /conversations/:id/report`. Создаёт `Report` с `targetType ∈ {CONVERSATION, MESSAGE}` (если передан `messageId`). Дубликаты по статусам OPEN/IN_REVIEW → 409.

## ENV (новые)

| Переменная | Default | Назначение |
|---|---|---|
| `CHAT_MESSAGES_BEFORE_REPLY` | `3` | G5 |
| `CHAT_IDEMPOTENCY_TTL_SECONDS` | `600` | TTL `clientMessageId` в Redis |

Добавлены в `apps/api/src/config/env.ts` (блок `// [track-G]`) и `.env.example`.

## Зависимости (новые)

- `apps/api`: `@nestjs/websockets@^11`, `@nestjs/platform-socket.io@^11`, `socket.io@^4.8.1`.
- `apps/web`: `socket.io-client@^4.8.1`.

## Гейты

- `pnpm --filter @avto05/validators typecheck` — ✅
- `pnpm --filter @avto05/api typecheck` — ✅ полный typecheck зелёный на момент финала. **Зона ответственности треков H/I/J:** если у них появятся ошибки в `modules/notifications/**`, `modules/reviews/**`, `modules/billing/**`, `worker/processors/**` — это к ним; в файлах трека G ошибок нет.
- `pnpm --filter @avto05/api lint` — ✅
- `pnpm --filter @avto05/api test` — ✅ **129/129** (5 PII + 4 message-limit + остальные).
- `pnpm --filter @avto05/api test:integration test/integration/bootstrap.spec.ts` — ✅ **10/10** (требует поднятого Postgres+Redis из `infra/compose/dev.yml`; на `POSTGRES_PORT=5433`: `DATABASE_URL='postgresql://avto05:avto05@localhost:5433/avto05?schema=public' pnpm --filter @avto05/api test:integration`). Прочие интеграционные suite-ы (reviews-bootstrap, billing-webhook, register-full-cycle) фейлят по своим причинам — вне трека G.
- `pnpm --filter @avto05/web typecheck` — ✅ по моим файлам (1 пред-ошибка в `notifications/NotificationPreferencesView.tsx` — track H).
- `pnpm --filter @avto05/web lint` — ✅ по моим файлам.
- `pnpm --filter @avto05/web test` — ✅ 3/3.

Bootstrap-test (`apps/api/test/integration/bootstrap.spec.ts`) поднимает реальный `AppModule` с `ChatModule + ConversationsModule + EventEmitterModule`, проверяет DI (`ConversationsService`, `ChatGateway`, `PiiDetectorService`) и 401/403 на эндпоинтах под `@Auth()`.

**Важное изменение в `apps/api/vitest.integration.config.ts`** (зафиксировано блоком `// [track-G]`): добавлен `unplugin-swc` с `decoratorMetadata: true` — без него Nest DI валится на `Test.createTestingModule(...).compile()` по причине, описанной в AGENT_GUIDE 17a (esbuild #257, не эмитит `Reflect.metadata("design:paramtypes", ...)`). Это разблокирует bootstrap-тесты для всех NestJS-треков, не только G.

## Точки интеграции с другими треками

### Для трека H (Notifications) — событие `chat.message.created` (реализовано)

`ConversationsService.sendMessage` после успешной записи сообщения эмитит событие через `EventEmitter2`:

```ts
import { OnEvent } from '@nestjs/event-emitter';
import {
  CHAT_MESSAGE_CREATED,
  type ChatMessageCreatedEvent,
} from '../conversations/conversations.events.js';

@Injectable()
export class ChatNotificationListener {
  @OnEvent(CHAT_MESSAGE_CREATED)
  async handle(event: ChatMessageCreatedEvent): Promise<void> {
    // event = { conversationId, messageId, senderId, recipientId, body, createdAt, flaggedPii }
    // -> queue 'mail' / 'push' / 'telegram' job для recipientId
  }
}
```

**Контракт payload:**

| Поле | Тип | Описание |
|---|---|---|
| `conversationId` | `string` | id диалога |
| `messageId` | `string` | id созданного сообщения |
| `senderId` | `string` | автор |
| `recipientId` | `string` | получатель (второй участник, не автор) |
| `body` | `string` | текст (для preview в push/mail) |
| `createdAt` | `string` (ISO) | время создания |
| `flaggedPii` | `boolean` | сработал ли детектор PII |

`EventEmitterModule.forRoot({ wildcard: false, delimiter: '.', maxListeners: 20 })` зарегистрирован в `AppModule` (`// [track-G]` блок). Имя события — константа `CHAT_MESSAGE_CREATED = 'chat.message.created'` экспортируется из `apps/api/src/modules/conversations/conversations.events.ts`.

### Для трека I (Reviews) — `conversationId`

`Review.conversationId` ссылается на `Conversation.id`. Контракт уважён: `Conversation.id` — `cuid2`, как и в `packages/db`. В моём `ConversationsService` есть приватный helper `findExisting(userId, listingId)`, не экспортирован — если треку I нужно проверять «есть ли диалог покупателя с продавцом», использовать `prisma.conversation.findUnique({ where: { listingId_buyerId: ... } })` напрямую (как делается у меня).

### Для трека K (Anti-fraud)

`Message.systemType = 'CONTACT_SHARED'` — стабильный сигнал PII. Можно использовать в скоринге без миграций.

## Известные deviations / нюансы

- **Поле `flaggedPii` в `Message` не существует в схеме.** Спецификация задачи требовала `message.flaggedPii=true`. Поскольку трогать `packages/db/prisma/schema.prisma` запрещено, persists через `Message.systemType = 'CONTACT_SHARED'` (значение присутствует в `DATABASE.md` как одно из возможных), а наружу выставляется `flaggedPii: boolean` через `mapMessageDto`. Если оркестратор хочет реальное boolean-поле — через `[contract-change]` PR в схему (`flaggedPii Boolean @default(false)`), маппер обновляется в один шаг.
- **Web access-token flow.** Track A не сохраняет access-token на клиенте. Я добавил локальный helper `apps/web/src/lib/api/conversations.ts → fetchAccessToken()`, который вызывает `POST /auth/refresh` (refresh лежит в HttpOnly cookie). Helper держит токен в памяти модуля. Это работает, но в будущем стоит унифицировать с `apiFetch` (трек A или общий рефактор).
- **`bg-warning/10` в Tailwind preset** — token `warning: '#F59E0B'`. Поскольку preset использует hex, opacity-modifier `/10` поддерживается Tailwind 3.4. Если упадёт на сборке — заменить на `bg-amber-50` или ввести явный токен.
- **Throttler в test-окружении выключен** (`skipIf: env.NODE_ENV === 'test'`). Поэтому unit-тест на лимит сообщений я строю через мок Prisma + проверку HttpException 429 от `TooManyRequests`, не через сам throttler.

## Запуск

```bash
docker compose -f infra/compose/dev.yml --env-file .env up -d
pnpm dev
```

REST: `http://localhost:4000/v1/conversations` (Bearer JWT).
WS: `ws://localhost:4000/ws` (Socket.IO, `auth.token`).
UI: `http://localhost:3000/messages`.

## Файлы (для ревью)

```
packages/validators/src/conversations.ts                    [new]
packages/validators/src/index.ts                            [+block // [track-G]]

apps/api/src/app.module.ts                                  [+block // [track-G]]
apps/api/src/config/env.ts                                  [+block // [track-G]]
apps/api/src/modules/chat/chat.module.ts                    [new]
apps/api/src/modules/chat/chat.gateway.ts                   [new]
apps/api/src/modules/conversations/conversations.module.ts  [new]
apps/api/src/modules/conversations/conversations.controller.ts [new]
apps/api/src/modules/conversations/conversations.service.ts [new]
apps/api/src/modules/conversations/conversations.mapper.ts  [new]
apps/api/src/modules/conversations/pii-detector.service.ts  [new]
apps/api/src/modules/conversations/__tests__/pii-detector.spec.ts [new]
apps/api/src/modules/conversations/__tests__/message-limit.spec.ts [new]
apps/api/src/modules/conversations/README.md                [new]
apps/api/test/integration/bootstrap.spec.ts                 [new]

apps/web/src/lib/api/conversations.ts                       [new]
apps/web/src/components/chat/ChatView.tsx                   [new]
apps/web/src/components/chat/ConversationList.tsx           [new]
apps/web/src/components/chat/useChatSocket.ts               [new]
apps/web/src/app/messages/page.tsx                          [new]
apps/web/src/app/messages/[id]/page.tsx                     [new]

.env.example                                                [+block # ---- [track-G] Chat ----]
docs/CHANGELOG-track-G.md                                   [new]
HANDOVER-track-G.md                                         [new]
```
