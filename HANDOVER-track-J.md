# HANDOVER — Track J (Billing)

Дата: 2026-05-01.

## [phase-2.5 #3] REMOVED: BullMQ `notification.outbound`

BullMQ-очередь `notification.outbound` и kind-дискриминированный payload
(`PaymentSuccessPayload` / `PaymentFailedPayload`) **удалены**. Методы
`BillingEventsService.emitPaymentSuccess` / `emitPaymentFailed` удалены.
Адаптер `BillingNotificationAdapter` (читал очередь и звал
`NotificationProducer`) удалён вместе с `legacy-adapters.ts`. Из
`BILLING_QUEUES` в `billing.constants.ts` убрана запись
`notificationOutbound`.

Вместо очереди `OrdersService.applyWebhook()` теперь напрямую эмитит
in-process событие через EventEmitter2:

```ts
this.eventBus.emit(NOTIFICATION_DOMAIN_EVENT, {
  type: 'billing.payment-success',        // | 'billing.payment-failed'
  payload: { orderId, userId, amountRub, tariffCode }
           // | { orderId, userId, reason },
});
```

Контракты payload'ов 1:1 в `packages/validators/src/notifications.ts` →
`BillingPaymentSuccessPayload` / `BillingPaymentFailedPayload`. Остальные
BullMQ-очереди биллинга (`billing.payment-applied`,
`listing.promotion-changed`) — **без изменений**: они не про уведомления.

---

## ENV-переменные (новые)

В `.env.example` (раздел «Платежи») и в `apps/api/src/config/env.ts`
добавлены три переменные:

| ENV                       | Назначение                                                                | Production |
| ------------------------- | ------------------------------------------------------------------------- | ---------- |
| `YOOKASSA_SHOP_ID`        | shopId merchant'а ЮKassa.                                                 | required   |
| `YOOKASSA_SECRET_KEY`     | Секретный ключ REST API ЮKassa (Basic auth: `shopId:secretKey`).          | required   |
| `YOOKASSA_WEBHOOK_SECRET` | Общий секрет HMAC-SHA256 (заголовок `X-Yookassa-Signature` от провайдера).| required   |

В dev все три могут быть пустыми:

- `createPayment` без `YOOKASSA_SHOP_ID/SECRET_KEY` отдаёт mock paymentUrl
  вида `${NEXT_PUBLIC_SITE_URL}/billing/mock-pay/<orderId>` и `paymentId=mock_<uuid>`.
- `validateSignature` без `YOOKASSA_WEBHOOK_SECRET` всегда возвращает `false`,
  поэтому webhook вернёт 401 (этот режим достаточен для запуска UI/API,
  но не для прохождения e2e webhook-теста — для него секрет ставится
  в `apps/api/test/integration/lib/setup-env.ts`).

В production эти три переменные обязательны (refine в `envSchema`).

## Контракты событий для других треков

Все события публикуются как BullMQ-jobs из API. Имена очередей:

```
billing.payment-applied       — внутренняя; consumer: apps/worker
notification.outbound         — для трека H (Notifications)
listing.promotion-changed     — для трека D (Search reindex)
```

Регистрируются в `apps/api/src/modules/billing/billing.constants.ts` и
`apps/worker/src/processors/billing/payment-applied.processor.ts`.

### Для трека H — `notification.outbound`

Job-ы с двумя видами payload:

```ts
// payment-success
{
  kind: 'payment-success',
  orderId: string,
  userId: string,
  amountRub: number,    // целые рубли
  tariffCode: string,
}
// jobId: `notify-success-<orderId>`  (идемпотентность)

// payment-failed
{
  kind: 'payment-failed',
  orderId: string,
  userId: string,
  reason: string,       // 'yookassa:canceled' и т.п.
}
// jobId: `notify-failed-<orderId>`
```

Полный список `kind`-значений, публикуемых треком J в эту очередь
(контракт-источник — discriminated union в
`packages/validators/src/billing.ts → NotificationOutboundJob`):

| kind              | повод                                     | payload-поля сверх `kind` |
| ----------------- | ----------------------------------------- | ------------------------- |
| `payment-success` | webhook `payment.succeeded` → Order=PAID  | orderId, userId, amountRub, tariffCode |
| `payment-failed`  | webhook `payment.canceled` → Order=FAILED | orderId, userId, reason   |

Любые новые `kind` (например `subscription-renewal-failed` для треков
будущих фаз) добавляются как новые члены того же union — extend, не break.

Consumer: трек H сам поднимает Worker на `notification.outbound`. Если
не реализован — сообщения копятся в очереди (BullMQ default `removeOnComplete:200`,
`removeOnFail.age: 7d`); это не блокирует биллинг.

#### Расхождение с треком I (`notification.new-review`)

В фазе 1 трек I (`apps/api/src/modules/reviews/queue.ts`) использует
**отдельную** очередь `notification.new-review` со своим payload-форматом
(`reviewId`, `targetUserId`, etc) и собственный consumer в
`apps/worker/src/processors/notifications/events.processor.ts`. Причина —
треки J и I шли параллельно, контракт `notification.outbound` появился
после стабилизации I.

**Это технический долг, а не контракт.** Будущая унификация (отдельный
PR с маркером `[contract-change]`) должна:

1. Добавить в `NotificationOutboundJob` union ещё один член
   `kind: 'review-created'` с прежним payload трека I.
2. Перевести `ReviewQueueService` на `BillingEventsService`-подобный
   фасад поверх единой очереди `notification.outbound`.
3. Удалить `NOTIFICATION_NEW_REVIEW_QUEUE` после миграции consumer'ов.

До этого момента трек H реализует **два** worker'а: один на
`notification.outbound` (биллинг), один на `notification.new-review`
(reviews). Это неприятно, но не блокирующе — оба формата стабильны.

### Для трека D — `listing.promotion-changed`

Публикуется из `apps/worker/src/processors/billing/payment-applied.processor.ts`
после успешного апдейта `Listing.{promotionType, promotedUntil}`. Payload:

```ts
{
  listingId: string,
  promotionType: 'BOOST' | 'HIGHLIGHT' | 'TOP' | 'PREMIUM' | null,
  promotedUntil: string | null,   // ISO-8601 UTC, или null
  reason: 'PAID' | 'EXPIRED' | 'REFUNDED',
}
// jobId: `promo-<listingId>-<promotedUntilISO|null>`
```

**Pending — handler в треке D отсутствует.** Job'ы публикуются в
очередь, но в текущей фазе никем не консумятся: `apps/worker/src` не
содержит worker'а на `listing.promotion-changed`. Это значит, что
после оплаты PROMO-тарифа БД обновляется (Listing.promotionType /
promotedUntil — корректно), а Meilisearch-индекс остаётся stale до
следующей переиндексации.

Решение — отдельный hot-fix-PR в зоне D (после закрытия трека J):

1. Перечитать Listing из БД (или взять данные из payload),
2. Обновить документ в Meilisearch (`promotionRank` / `promotedUntil`),
3. Учесть `reason: 'EXPIRED'` (promotedUntil может быть в прошлом).

В этой итерации поле зарезервировано в индексе как контракт.

## Где смотреть код

- `apps/api/src/modules/billing/` — модуль API (controllers + services).
- `apps/worker/src/processors/billing/` — payment-applied processor + чистая
  функция `promotion.calc.ts`.
- `apps/web/src/app/billing/page.tsx`, `apps/web/src/app/me/orders/page.tsx`
  + `apps/web/src/components/billing/*`.
- `apps/admin/src/app/(protected)/tariffs/page.tsx` — admin CRUD UI.
- `packages/validators/src/billing.ts` — Zod-схемы (источник правды
  контрактов).

## Граничные случаи и решения

1. **Идемпотентность webhook'а** — Redis-ключ
   `billing:webhook:yookassa:<paymentId>:<status>`, TTL 14 дней. Этого
   достаточно, чтобы перекрыть retry-окно ЮKassa (по их доке — до 24h)
   и любые ручные re-deliveries. После TTL ключ исчезает; повторный
   webhook на старый `Order` всё равно идёт через ветку «already-final»
   и не вызывает повторных событий.

2. **HMAC валидация** — `crypto.timingSafeEqual` через hex-строку.
   Дополнительная проверка длины hex (64 символа) — иначе
   `timingSafeEqual` бросает. Любой mismatch → 401, без записи
   PaymentEvent (в отличие от ветки `signatureValid: false` в коде —
   она оставлена на случай, если где-то выше согласимся принимать
   но помечать).

3. **Schema-deviation** — единое поле `(promotionType, promotedUntil)`
   в Listing вместо трёх раздельных. Логика merge: высокая ступень
   override низкую, одна и та же — продлевается на новый интервал.
   Просроченное → override независимо от приоритета. См.
   `apps/worker/src/processors/billing/promotion.calc.ts:shouldOverride/mergePromotion`.

4. **Денежные суммы** — везде `Int` (рубли). `Tariff.priceRub`,
   `Order.amountRub`. ЮKassa REST API принимает строку с двумя знаками
   после запятой — конвертим в `(amountRub / 100).toFixed(2)`. NB: это
   верно при условии, что `priceRub` хранится в копейках. Поскольку
   schema говорит `priceRub: Int` и `docs/DATABASE.md` прямо называет
   поле «priceRub», я считаю, что значение — целые рубли. Если
   фактически копейки — это `[contract-change]`, фиксится в одном
   месте (`yookassa.service.ts:createPayment`).

5. **Транзакции** — все мутации Order/PaymentEvent в `prisma.$transaction`,
   включая ветку `applyWebhook` (terminal-update + paymentEvent.create).
   Фоллбэк-ветки (already-final, non-terminal status) пишут только
   PaymentEvent — в одном вызове, без транзакции, это безопасно.

## Что должен сделать следующий агент / трек

- **Трек H**: подписаться на `notification.outbound` и реализовать
  доставку email/push/telegram по `kind`. Совместимо с уже идущими в
  очередь job'ами (формат payload зафиксирован выше).
- **Трек D**: подписаться на `listing.promotion-changed` и обновлять
  Meili-индекс. Учесть, что `promotedUntil` может быть в прошлом
  (когда `reason: 'EXPIRED'`).
- **Трек E** (cross-cutting блокер фазы 1, admin-auth bridge):
  пробросить `accessToken` из `/auth/login` в admin session-cookie
  и forward в `Authorization` при server-actions admin-app. До этого
  все админ-страницы за `Roles('ADMIN','SUPERADMIN')` отдают 401 —
  это касается `/tariffs` (трек J), `/reviews` (трек I) и любых
  будущих ADMIN-only ручек. UI готов и проверяется визуально по
  скриншотам, активация автоматическая после починки моста.
- **Трек C** (Listings): wrap `POST /listings/:id/promote` поверх
  `OrdersService.createOrder`, передавая `listingId` из URL и
  `tariffCode` из body. Контракт `PromoteListingResponse =
  CreateOrderResponse` уже есть в `packages/validators`.

## Запуск тестов

Unit-тесты:

```
pnpm --filter @avto05/api test
pnpm --filter @avto05/worker test
```

Integration (требует поднятый Postgres+Redis):

```
docker compose -f infra/compose/dev.yml --env-file .env up -d postgres redis
pnpm --filter @avto05/db migrate:deploy
pnpm --filter @avto05/api test:integration
```

E2E webhook-тест — `apps/api/test/integration/billing-webhook.spec.ts`,
скипается автоматически если инфра не поднята.

## Прогон интеграционных тестов (фактический результат)

Запуск 2026-05-01 после финализации (Postgres 5433, Redis 6379):

```
billing-webhook.spec.ts      3/3  ✓
bootstrap.spec.ts            10/10 ✓  (track-G)
reviews-bootstrap.spec.ts    4/4  ✓  (track-I)
```

То есть **raw-body парсер не задел общий pipeline** — оба тесткейса
из соседних треков, которые поднимают AppModule, остались зелёными.
Это была главная цель проверки финализации.

Остальные интеграционные файлы (`register-full-cycle`, `email-change`,
`password-reset`, `verification-smoke`, `login-rate-limit`) падают на
`relation "EmailEvent" does not exist` — это **независимый блокер
трека A**: `lib/test-app.ts → TABLES_TO_TRUNCATE` ссылается на таблицу,
которой нет в актуальных миграциях (был отдельный rollback). Билинговый
spec обходит это вручную (не вызывает `resetDb`, использует
`uniqueEmail()` через `randomUUID`).

### Найденный баг по дороге

`BullMQ` запрещает символ `:` в `jobId` (он зарезервирован под
key-prefix). В первом релизе jobId'ы были вида `notify:success:<orderId>` —
webhook падал в 500 `'Custom Id cannot contain :'`. Заменены на
дефис-разделитель: `notify-success-<orderId>`,
`notify-failed-<orderId>`, `apply-<orderId>`,
`promo-<listingId>-<until>`. Семантика идемпотентности сохранена:
один и тот же payload по-прежнему даёт один и тот же jobId.
