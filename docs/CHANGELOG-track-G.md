# CHANGELOG — track-G (Chat)

## 2026-05-01 — Initial implementation

### Добавлено

- **API**
  - `apps/api/src/modules/chat/` — `ChatGateway` (Socket.IO, JWT, rooms `user:<id>`, `conversation:<id>`).
  - `apps/api/src/modules/conversations/`:
    - REST: `GET /conversations`, `GET /conversations/:id`, `GET /conversations/:id/messages`, `POST /conversations/:id/messages`, `POST /conversations/:id/read`, `POST /conversations/start`, `POST /conversations/:id/report`.
    - `PiiDetectorService` (G4) — телефоны/email/@-handle/URL.
    - Лимит подряд идущих сообщений (G5) — `CHAT_MESSAGES_BEFORE_REPLY`.
    - Идемпотентность по `clientMessageId` через Redis.
    - Throttle 60/мин на `POST /conversations/:id/messages`.
    - Guard `RequireVerifiedPhoneGuard` на `POST /conversations/start`.
- **Web**
  - `apps/web/src/app/messages/page.tsx` — список диалогов.
  - `apps/web/src/app/messages/[id]/page.tsx` — окно диалога.
  - `apps/web/src/components/chat/`:
    - `ConversationList.tsx`, `ChatView.tsx`, `useChatSocket.ts`.
  - `apps/web/src/lib/api/conversations.ts` — клиент с access-token-refresh.
- **Validators**
  - `packages/validators/src/conversations.ts` — `SendChatMessageRequest`, `ChatMessageDto`, `ReportConversationRequest`, `TypingEvent`.
  - Реэкспорт через `// [track-G]` в `packages/validators/src/index.ts`.
- **Тесты**
  - Unit: `pii-detector.spec.ts`, `message-limit.spec.ts`.
  - Integration: `apps/api/test/integration/bootstrap.spec.ts` — поднимает AppModule с ChatModule + ConversationsModule, проверяет защиту эндпоинтов.

### ENV (новые)

| Переменная | Default | Назначение |
|---|---|---|
| `CHAT_MESSAGES_BEFORE_REPLY` | `3` | G5: лимит сообщений до ответа собеседника |
| `CHAT_IDEMPOTENCY_TTL_SECONDS` | `600` | TTL дедупа `clientMessageId` |

### Зависимости (новые)

- `apps/api`: `@nestjs/websockets`, `@nestjs/platform-socket.io`, `socket.io`.
- `apps/web`: `socket.io-client`.

### Контракты

- Не менялись (см. `docs/API.md`, раздел Чат). `chat.ts` базовый — без правок. `conversations.ts` — расширение для трека G.

### Schema

- `Conversation` / `Message` / `Report` — без изменений (схема Фазы 0).
- `flaggedPii` персистится через существующее поле `Message.systemType = 'CONTACT_SHARED'` (без миграции).
