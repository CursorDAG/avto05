# HANDOVER-track-H — контракт для треков-производителей событий

**Дата:** 2026-05-01 (actualized в phase-2.5 #3)

## [phase-2.5 #3] REMOVED: legacy-adapters

Три адаптера (`ChatNotificationListener` на EventEmitter2, `ReviewNotificationAdapter`
на BullMQ `notification.new-review`, `BillingNotificationAdapter` на BullMQ
`notification.outbound`) **удалены**. Файл `legacy-adapters.ts` удалён.

Вместо трёх каналов — один in-process EventEmitter2 канал `notification.event`
(константа `NOTIFICATION_DOMAIN_EVENT`) с дискриминированным payload
(`NotificationDomainEvent` в `@avto05/validators/notifications.ts`).
Единственный подписчик — `NotificationsListener` в
`apps/api/src/modules/notifications/notifications.listener.ts`.
Pure-маппинги → `mappers.ts`.

Продьюсеры (G — ConversationsService, I — ReviewsService, J — OrdersService)
теперь зовут:

```ts
this.eventBus.emit(NOTIFICATION_DOMAIN_EVENT, {
  type: 'chat.message.created',   // | 'review.created' | 'billing.payment-success' | 'billing.payment-failed'
  payload: { /* строго по схеме */ },
});
```

`NotificationProducer.publishTyped` / `publish` оставлены как API модуля H для
сценариев, где `NotificationEvent` уже готов (`EMAIL_VERIFY`,
`LISTING_APPROVED/REJECTED`). BullMQ-очередь `notifications.events` — без
изменений: наполняется `NotificationProducer`, читается worker-процессом
трека H (`events.processor.ts`).

---

Трек H владеет всем флоу уведомлений: фан-аут domain events → каналы (email / whatsapp / push / telegram). Другие треки **публикуют события**, не трогая каналы напрямую.

## Как опубликовать событие из своего трека

```ts
import { NotificationProducer } from 'apps/api/src/modules/notifications/notification-queues.module.js';

@Injectable()
class MyService {
  constructor(private readonly notifications: NotificationProducer) {}

  async onSomething(userId: string) {
    await this.notifications.publishTyped({
      type: 'NEW_MESSAGE',          // см. NotificationEventType
      userId,
      title: 'Новое сообщение',
      body: 'Иван: "Здравствуйте, готов посмотреть авто завтра"',
      meta: { conversationId: 'c123', url: '/chat/c123' },
      dedupeKey: 'msg:c123:m456',   // опционально, иначе hash(payload)
    });
  }
}
```

`NotificationProducer` экспортируется глобальным модулем `NotificationQueuesModule` — DI работает в любом модуле.

## Каноничные имена событий и продьюсеры

| Тип события            | Продьюсер  | Когда                                                |
| ---------------------- | ---------- | ---------------------------------------------------- |
| `EMAIL_VERIFY`         | auth       | существующий, перенести при миграции (опционально)   |
| `LISTING_APPROVED`     | listings   | модерация одобрила объявление                        |
| `LISTING_REJECTED`     | listings   | модерация отклонила                                  |
| `NEW_MESSAGE`          | track G    | новое сообщение в чате (адресат — owner conversation)|
| `NEW_RESPONSE`         | track G    | первый отклик на объявление продавца                 |
| `NEW_REVIEW`           | track I    | новый отзыв опубликован (адресат — кому отзыв)        |
| `PAYMENT_SUCCESS`      | track J    | успешная оплата (адресат — плательщик)               |
| `ORDER_FAILED`         | track J    | оплата не прошла после retries                       |

## Job-payload контракт

`NotificationEvent` (validators):

```
{ type, userId, title, body, meta, dedupeKey? }
```

- `title` — короткий заголовок (≤200 символов).
- `body` — полный текст (≤2000), используется как preview в email/push, основной текст в WhatsApp/Telegram.
- `meta.url` — относительный путь куда вести юзера при клике на push.
- `dedupeKey` — стабильный идентификатор события на стороне продьюсера. Без него jobId выводится из payload hash, что в редких случаях схлопывает разные события (если title/body/meta идентичны).

## Очереди

| Имя                       | Назначение                                | Concurrency |
| ------------------------- | ----------------------------------------- | ----------- |
| `notifications.events`    | вход — фан-аут                            | 8           |
| `notifications.email`     | UniSender Go                              | 4           |
| `notifications.whatsapp`  | Green API (rate-limit 10/мин)             | 1           |
| `notifications.push`      | Web Push (VAPID)                          | 4           |
| `notifications.telegram`  | Bot API                                   | 4           |

Все очереди уже зарегистрированы в `NotificationQueueRegistry` (api side) и в worker (`@avto05/worker/processors/notifications`). Не создавайте параллельных queue-инстансов с этими именами — состояние конфликтнет.

## Публикация vs прямой вызов канала

- **НЕ** добавляйте напрямую в `notifications.email|whatsapp|push|telegram` из своего трека. Используйте только `notifications.events` через `NotificationProducer`.
- Прямые каналы используются только worker'ом фан-аута (events.processor) и при необходимости — admin-инструментами.

## Legacy-адаптеры (Phase 2)

В `apps/api/src/modules/notifications/legacy-adapters.ts` живут три промежуточных адаптера, потому что G/I/J уже зафиксировали свои каналы публикации **до** введения `NotificationProducer`. Все три консумят свой канал и вызывают `producer.publishTyped()` — фан-аут далее единый.

| Источник | Канал                                  | Тип события H        | Адаптер                      |
| -------- | -------------------------------------- | -------------------- | ---------------------------- |
| G (chat) | EventEmitter2 `chat.message.created`   | `NEW_MESSAGE`        | `ChatNotificationListener`   |
| I        | BullMQ `notification.new-review`       | `NEW_REVIEW`         | `ReviewNotificationAdapter`  |
| J        | BullMQ `notification.outbound` (kind)  | `PAYMENT_SUCCESS` / `ORDER_FAILED` | `BillingNotificationAdapter` |

Маппинг — pure-функции `mapChatMessageToNotification` / `mapNewReviewToNotification` / `mapBillingOutboundToNotification` в том же файле, покрыты `apps/api/test/notifications/legacy-adapters.spec.ts`. Удаление этих адаптеров — задача Phase 2.5 (см. technical debt ниже).

## ENV (новые)

См. `.env.example` блок `[track-H]`:

- `UNISENDER_API_KEY` (или `UNISENDER_GO_API_KEY`)
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
- `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_BOT_BACKEND_SECRET`, `TELEGRAM_API_BASE_URL`
- `WHATSAPP_NOTIFY_RATE_PER_MINUTE` (default 10)

## Что трек H не делает (для ясности)

- Не модифицирует `User.notificationPreference` за треки. Каждый трек НЕ должен включать каналы за юзера.
- Не отвечает за email-верификацию аккаунта (это auth/mailer). Только за «уведомления как фид».
- Не реплицирует события в WebSocket (`socket:notification`) — это задача track G/socket.io gateway, который слушает `notifications.events` отдельным consumer'ом (если потребуется — добавьте отдельную worker-очередь, но не подменяйте её).

## Что осталось как technical debt

- **[contract-change] pending — Phase 2.5 hot-fix-PR.** Унификация шины уведомлений: мигрировать G/I/J на прямой вызов `NotificationProducer.publishTyped()` (либо на единое `EventEmitter2` событие `notification.event`), удалив три legacy-канала (`EventEmitter2 'chat.message.created'`, BullMQ `notification.new-review`, BullMQ `notification.outbound`) и три адаптера в `apps/api/src/modules/notifications/legacy-adapters.ts`. Контракт `NotificationEvent` в `packages/validators/src/notifications.ts` — единственная замена. Совместимость: оставить адаптеры включёнными в течение одного релиза, чтобы не словить рассинхрон при rolling deploy; затем удалить.
- ~~Web Push без AES128GCM payload encryption (минимальный VAPID, без полезной нагрузки в push body). SW использует fallback. Закроется добавлением npm `web-push` в worker.~~ Закрыто 2026-11-08: worker использует `web-push` (RFC 8291 payload + RFC 8292 VAPID), SW показывает title/body из payload. См. `docs/CHANGELOG-track-H.md` H3.1.
- WhatsApp шаблоны — пока plain text из `title + body`. Отдельные стилизованные шаблоны (с эмодзи и кнопками) — следующий шаг.
- SMS-канал в матрице зарезервирован, но провайдер не реализован.
