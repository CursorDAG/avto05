# `apps/api` — модуль `reviews` (Track I)

Региональные отзывы продавец↔покупатель + бейджи доверия.

## Эндпоинты

| Метод | Путь | Доступ |
|---|---|---|
| GET | `/v1/users/:id` | public, optional auth |
| GET | `/v1/users/:id/reviews` | public, optional auth (для PENDING/REJECTED — только `MODERATOR+` или владелец) |
| POST | `/v1/users/:id/reviews` | auth, throttle 5/час |
| GET | `/v1/mod/reviews?status=PENDING&cursor=...` | `MODERATOR+` |
| POST | `/v1/mod/reviews/:id/approve` | `MODERATOR+` |
| POST | `/v1/mod/reviews/:id/reject` | `MODERATOR+` |

## Eligibility отзыва

- Запрещён self-review (`author === target`).
- Если передан `conversationId` — автор должен быть участником диалога,
  и пара (author, target) должна совпадать с (buyer, seller) — определяет
  `type = BUYER_TO_SELLER | SELLER_TO_BUYER`.
- Если `conversationId` не передан — должен существовать **хотя бы один**
  Conversation между автором и target. Без диалога отзыв невозможен.
- Уникальность `(authorId, conversationId)` — Prisma constraint `@@unique`.
  Для случая `conversationId === null` уникальность Postgres не гарантирует;
  service делает дополнительный `findFirst`.

## Премодерация

Управляется env `REVIEWS_REQUIRE_APPROVAL`:

- `1` (default) — `Review.status = PENDING`, попадает в `/mod/reviews`,
  становится `APPROVED` после `POST /mod/reviews/:id/approve`. Рейтинг
  пересчитывается **только** на approve.
- `0` — `Review.status = APPROVED` сразу при создании, событие
  `review.rating-recalc` эмитится сразу.

## Расчёт рейтинга

Денормализованный — `User.rating` (Float, 0..5, округление до 2 знаков),
`User.reviewsCount` (Int, count APPROVED).

Триггер пересчёта — domain event `review.rating-recalc` (BullMQ).
Обработчик: `apps/worker/src/processors/review-rating.processor.ts` (production)
и `inline-worker.host.ts` (dev/CI под `WORKER_INLINE=1`). Обе реализации
используют одну и ту же чистую логику из `rating.ts` и оборачиваются в
`prisma.$transaction`.

## Бейджи

Чистая функция `computeSellerBadges(facts)` из `badges.service.ts`.

| Кинд | Условие |
|---|---|
| `VERIFIED` | `verifiedPhones.count > 0 && verificationRequest.status === 'APPROVED'` |
| `DEALER` | `role === 'DEALER' \|\| isDealer === true` |
| `TENURE` | `floor((now - createdAt) / 1y) >= 1` |

Тесты: `__tests__/badges.spec.ts`.

## Запуск тестов

```bash
pnpm --filter @avto05/api test               # юнит, без БД
pnpm --filter @avto05/api test:integration   # требует Postgres+Redis
```
