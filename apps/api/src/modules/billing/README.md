# Billing (Track J)

NestJS-модуль биллинга: тарифы, заказы, ЮKassa, продвижение объявлений,
дилерские лимиты.

## Точки входа (HTTP)

- `GET /v1/billing/tariffs` — публичный список активных тарифов.
- `POST /v1/billing/orders` — создаёт `Order(PENDING)` + платёж в ЮKassa,
  возвращает `{ orderId, paymentUrl }`. Требует JWT.
- `GET /v1/billing/orders/:id` — детали заказа (только владелец).
- `POST /v1/billing/webhook/yookassa` — public, HMAC-SHA256 валидация.
- `GET /v1/me/orders?cursor=&limit=` — история платежей пользователя.
- `GET|POST|PATCH|DELETE /v1/admin/tariffs` — CRUD (ADMIN/SUPERADMIN).

## Файлы

- `billing.module.ts` — корневой Nest-модуль.
- `tariffs.service.ts` — Tariff CRUD + Zod-валидация `features`.
- `orders.service.ts` — создание/listing/applyWebhook (идемпотентный).
- `yookassa.service.ts` — REST API клиент + HMAC + parser webhook'а.
- `billing-events.service.ts` — публикация в BullMQ-очереди (контракты
  событий — см. `HANDOVER-track-J.md`).
- `dealer-limits.service.ts` — расчёт активных дилерских лимитов.
- `inline-billing-worker.host.ts` — inline-режим обработчика
  `billing.payment-applied` под `WORKER_INLINE=1` (dev/CI).
- `billing.constants.ts` — имена очередей и константы биллинга.
- `*.controller.ts`, `billing.mapper.ts` — HTTP-слой и маппинг в DTO.

## ENV

- `YOOKASSA_SHOP_ID` / `YOOKASSA_SECRET_KEY` — REST API.
- `YOOKASSA_WEBHOOK_SECRET` — HMAC.

В dev все три могут быть пустыми (см. `HANDOVER-track-J.md`).

## Тесты

- `__tests__/yookassa.service.spec.ts` — HMAC, parseNotification, mock-mode.
- `__tests__/orders-webhook.spec.ts` — applyWebhook end-to-end (mocked
  prisma+redis): PAID flow, идемпотентность, FAILED, already-final.
- `apps/worker/src/processors/billing/__tests__/promotion.calc.spec.ts`
  — чистая логика merge/override продвижения.
- `apps/api/test/integration/billing-webhook.spec.ts` — bootstrap
  AppModule + e2e webhook flow (требует Postgres+Redis).

## Документация

- `docs/CHANGELOG-track-J.md` — что сделано.
- `HANDOVER-track-J.md` — контракты событий, ENV, известные ограничения.
