# CHANGELOG — Track J (Billing)

Дата старта: 2026-05-01.

## J1..J5 — первая итерация

### J1 — Тарифы CRUD

- `GET /v1/billing/tariffs` (public) — активные тарифы, отсортированы по цене.
- `GET /v1/admin/tariffs` (ADMIN/SUPERADMIN) — все тарифы, включая неактивные.
- `POST /v1/admin/tariffs` — создание (валидация Zod `CreateTariffRequest`).
- `PATCH /v1/admin/tariffs/:id` — частичное обновление.
- `DELETE /v1/admin/tariffs/:id` — физическое удаление, если на тариф нет
  ни одного `Order`; иначе — soft deactivate (`isActive=false`).

Tariff.features валидируется как union по `kind`:

- `BOOST` / `TOP` / `PREMIUM`: `{ kind, promotionDays? }`.
- `DEALER`: `{ kind: 'DEALER', dealer: { activeListingsLimit, premiumPerMonth } }`.

### J2 — ЮKassa интеграция

- `POST /v1/billing/orders` — в одной транзакции создаёт `Order(PENDING)`,
  затем вызывает `yookassa.createPayment`. В dev (без `YOOKASSA_SHOP_ID`)
  — возвращает mock `paymentUrl` вида `/billing/mock-pay/<orderId>`.
- `POST /v1/billing/webhook/yookassa` — public-route, **обязательная**
  HMAC-SHA256 валидация (заголовок `X-Yookassa-Signature`, секрет
  `YOOKASSA_WEBHOOK_SECRET`). При невалидной подписи — 401 без обработки.
- Идемпотентность: ключ Redis `billing:webhook:yookassa:<paymentId>:<status>`
  c TTL 14 дней. Повторный webhook → возвращает `{status: "duplicate"}`,
  без побочных эффектов.
- Все денежные суммы — `Int`-копейки/рубли (`amountRub`); никакого float.
- Все мутации Order/PaymentEvent — внутри `prisma.$transaction`.
- Raw-body capture для HMAC реализован в `apps/api/src/main.ts` через
  `addContentTypeParser` (только URL `/v1/billing/webhook/*` сохраняет
  rawBody, остальные роуты затронуты только заменой парсера на эквивалентный).

### J3 — Продвижение объявлений

- Чистая функция `computePromotionEffect(features, durationDays, now)` в
  `apps/worker/src/processors/billing/promotion.calc.ts`. Покрыта
  unit-тестами на все ветки (BOOST/TOP/PREMIUM/DEALER, продление,
  приоритет одной ступени над другой).
- BullMQ-очередь `billing.payment-applied` (потребитель — apps/worker
  и inline-host в API под `WORKER_INLINE=1`). После `Order=PAID` ставит
  job, processor применяет `Listing.{promotionType, promotedUntil}` в
  транзакции и публикует событие в `listing.promotion-changed` (контракт
  для трека D).

### J4 — Дилерские пакеты

- `Tariff.features.kind === 'DEALER'`, привязка к `User.isDealer` (отказ
  403, если user не дилер). Не привязывается к Listing.
- `DealerLimitsService.getCurrent(userId)` — возвращает суммарные лимиты
  на сейчас по всем активным `PAID` дилерским заказам, истечение по
  `Tariff.durationDays` от `paidAt`. Для трека C/F (`/me/limits` будет
  потреблять).

### J5 — История платежей

- `GET /v1/me/orders?cursor=...&limit=...` — cursor pagination по
  `(createdAt desc, id desc)`. По умолчанию 20, max 100.
- `GET /v1/billing/orders/:id` — детали заказа (только владелец, иначе 404).
- Web: `apps/web/src/app/me/orders/page.tsx` + `OrdersView` (cursor
  «Показать ещё»).
- Web: `apps/web/src/app/billing/page.tsx` + `TariffsView` (тарифы +
  кнопка «Купить» → `paymentUrl`).
- Admin: `apps/admin/src/app/(protected)/tariffs/page.tsx` (пагинация
  таблицы и формы создания; см. примечание ниже про авторизацию).

## События для других треков

См. `HANDOVER-track-J.md` — раздел «Контракты событий».

## Изменения в shared-файлах

Все блоки помечены `// [track-J]`:

- `apps/api/src/app.module.ts` — импорт и регистрация `BillingModule`.
- `apps/api/src/main.ts` — content-type parser с raw-body для webhook'ов.
- `apps/api/src/config/env.ts` — `YOOKASSA_SHOP_ID/SECRET_KEY/WEBHOOK_SECRET`
  - production refinement.
- `apps/api/test/integration/lib/setup-env.ts` — дефолтный
  `YOOKASSA_WEBHOOK_SECRET` для интеграционных тестов.
- `apps/worker/src/main.ts` — регистрация `createPaymentAppliedRuntime`.
- `apps/worker/package.json` — экспорты
  `./processors/billing/payment-applied` и `./processors/billing/promotion-calc`.
- `apps/admin/src/components/layout/Sidebar.tsx` — пункт «Тарифы».
- `.env.example` — `YOOKASSA_WEBHOOK_SECRET` + комментарий блока.

`packages/validators/src/billing.ts` (ранее существовал, я расширил
схемами `TariffKind`, `TariffFeatures`, `CreateTariffRequest`,
`UpdateTariffRequest`, `OrderListQuery`, `DealerLimitsDto`).

## Тесты

- `apps/worker/src/processors/billing/__tests__/promotion.calc.spec.ts`
  — расчёт эффектов продвижения (8 кейсов).
- `apps/api/src/modules/billing/__tests__/yookassa.service.spec.ts`
  — HMAC валидация (положительный, tampered, missing header, wrong
  length, empty secret), parseNotification, mock-режим createPayment.
- `apps/api/src/modules/billing/__tests__/orders-webhook.spec.ts`
  — applyWebhook: PAID-flow, идемпотентность повтора, FAILED для
  canceled, no-op для уже терминального Order. Mock prisma+redis.
- `apps/api/test/integration/billing-webhook.spec.ts`
  — bootstrap AppModule с BillingModule + e2e webhook flow (валидная
  HMAC → PAID + PaymentEvent + идемпотентность; невалидная → 401, Order
  не меняется). Skip-нется автоматически без Postgres+Redis.

## Известные ограничения / задачи на потом

1. **Schema-deviation от спеки задачи — ЗАКРЫТО 2026-10-31.**
   Спека просила раздельные сроки продвижений. Промежуточное решение
   (одно поле `promotionType/promotedUntil`) давало только одну ступень
   одновременно и приводило к потере бонуса: «Срочно» и «ТОП» затирали
   друг друга. Контракт заменён на таблицу `ListingPromotion`
   (`[contract-change 2026-10-31]`): типы независимы, у каждого свой `until`,
   повторная покупка того же типа продлевает срок. Единая логика —
   `mergePromotions` в `@avto05/validators`.

2. **Tariff `code` admin-формы — UPPER_SNAKE_CASE**, валидация на
   стороне validator. UI без JS-проверки — пользователь увидит 400 от
   API.

3. **Admin-tariffs UI: server-actions DELETE/POST уйдут без
   Authorization-header**, так как admin-login пока не плюмбит JWT в
   admin-session-cookie (та же ситуация в треке I, см. их HANDOVER).
   Зафиксировано как явное ограничение в UI и для конечного фикса
   ждём трек E. До этого — Swagger UI (`/docs`) с прямым Bearer.

4. **`POST /listings/:id/promote`** (раздел Listings в `docs/API.md`)
   — этот эндпоинт в треке C-not-mine; контракт остаётся валидным:
   он может тонким wrapper'ом вызывать `OrdersService.createOrder` с
   `tariffCode` из body. Не реализован в этой итерации.

5. **TINKOFF** провайдер задекларирован в БД (`Order.provider: String`),
   но не реализован. Заглушка только для ЮKassa.

6. **Notifications outbound события** (`payment-success`/`payment-failed`)
   эмитятся в очередь `notification.outbound`. Трек H должен
   подключить consumer; формат payload зафиксирован в HANDOVER.

7. **PromotionType.HIGHLIGHT** в schema присутствует, но в этой
   итерации не имеет соответствующего kind в `TariffFeatures`.
   Зарезервировано на будущее (например, выделение цветом без
   закрепа в топе).

## Финализация (2026-05-01)

### Извлечён shared raw-body парсер

`apps/api/src/modules/billing/webhook-raw-body.ts` — функция
`registerWebhookRawBody(fastify)` идемпотентно ставит парсер
`application/json`, который сохраняет оригинальный текст тела в
`req.rawBody` для путей `/v1/billing/webhook/*` (нужно для HMAC).

Используется одинаково в:

- `apps/api/src/main.ts` (production bootstrap, после `NestFactory.create`,
  до `app.listen`).
- `apps/api/test/integration/lib/test-app.ts` (между `app.init()` и
  `fastify.ready()` — после ready Fastify запрещает
  `addContentTypeParser`).

### Фикс BullMQ jobIds

BullMQ запрещает символ `:` в `jobId`. Все jobIds в
`billing-events.service.ts` переведены с `:` на `-`:

- `apply-<orderId>` (было `apply:<orderId>`)
- `notify-success-<orderId>`
- `notify-failed-<orderId>`
- `promo-<listingId>-<until>`

Без этого webhook валился в 500 `Custom Id cannot contain :`.

### Прогон integration-тестов

billing-webhook 3/3, bootstrap (track-G) 10/10, reviews-bootstrap
(track-I) 4/4 — все зелёные. Подтверждение, что raw-body парсер не
задел AppModule-bootstrap соседних треков.
