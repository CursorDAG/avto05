# CHANGELOG — Track I (Reviews & Trust)

## 2026-05-01 — initial implementation

### Added

- `apps/api/src/modules/reviews/` — модуль NestJS:
  - `reviews.controller.ts` — `GET /v1/users/:id`, `GET /v1/users/:id/reviews`,
    `POST /v1/users/:id/reviews` (cursor pagination, фильтры по `type`/`status`,
    optional auth для list, throttle 5/час на create).
  - `mod-reviews.controller.ts` — `GET /v1/mod/reviews?status=PENDING|APPROVED|REJECTED`,
    `POST /v1/mod/reviews/:id/approve`, `POST /v1/mod/reviews/:id/reject`.
    Защищены `RolesGuard` (`MODERATOR`, `ADMIN`, `SUPERADMIN`).
  - `reviews.service.ts` — eligibility (self-review, conversation participant,
    duplicate), создание Review с PENDING/APPROVED по `REVIEWS_REQUIRE_APPROVAL`,
    rating summary через `groupBy`.
  - `mod-reviews.service.ts` — approve/reject с эмиссией `review.rating-recalc`.
  - `badges.service.ts` — чистая функция `computeSellerBadges` + service-обёртка
    через Prisma. Бейджи: `VERIFIED` (телефон + документы), `DEALER`
    (`role=DEALER` или `isDealer`), `TENURE` (≥ 1 год, плюрализация ru).
  - `rating.ts` — чистая `computeAverage` + транзакционная `recalcUserRating`
    (UPDATE `User.rating` / `User.reviewsCount` только по `APPROVED`).
  - `eligibility.ts` — чистая логика проверки eligibility отзыва.
  - `review-queue.service.ts` — публикация в `review.rating-recalc` и
    `notification.new-review` (BullMQ, payload в `queue.ts`).
  - `inline-worker.host.ts` — inline-обработчик `review.rating-recalc` под
    `WORKER_INLINE=1`.
- `apps/api/src/modules/reviews/__tests__/`:
  - `badges.spec.ts` — 7 кейсов (все три бейджа, плюрализация, edge-cases).
  - `eligibility.spec.ts` — 6 кейсов.
  - `rating.spec.ts` — 4 кейса.
- `apps/api/test/integration/reviews-bootstrap.spec.ts` — поднятие AppModule
  с `ReviewsModule`, smoke-кейсы 401/403/404 на новых эндпоинтах.
- `apps/worker/src/processors/review-rating.processor.ts` — production-обработчик
  `review.rating-recalc` с тем же `recalcUserRating` (через `$transaction`).
  Подключён в `apps/worker/src/main.ts` маркером `// [track-I]`.
- `apps/web/src/components/reviews/` — `Stars`, `ReviewCard`, `ReviewsList`,
  `ReviewForm`, `BadgeList`.
- `apps/web/src/app/users/[id]/page.tsx` — публичная карточка продавца с
  бейджами, рейтингом и списком отзывов (SSR, ISR 30 сек).
- `apps/admin/src/app/(protected)/reviews/page.tsx` — очередь модерации с
  кнопками approve / reject через server actions.
- `apps/admin/src/components/layout/Sidebar.tsx` — пункт «Отзывы».
- `packages/validators/src/reviews.ts` — `ReviewListQuery`, `ModReviewListQuery`,
  `RejectReviewRequest`, `SellerBadgeKind`, `SellerBadgeDto`, `RatingSummaryDto`,
  `UserTrustDto`, `UserPublicWithTrust`.
- `apps/api/src/config/env.ts` — env `REVIEWS_REQUIRE_APPROVAL` (`0|1`,
  по умолчанию `1`).
- `.env.example` — соответствующая запись с описанием.

### Changed

- `apps/api/src/app.module.ts` — добавлен `ReviewsModule` (маркер `// [track-I]`).
- `apps/worker/src/main.ts` — добавлен `createReviewRatingWorker` (маркер `// [track-I]`).

### Contracts emitted

- Очередь `review.rating-recalc` — payload `ReviewRatingRecalcJob`. Эмитится
  при создании APPROVED-отзыва и при approve/reject-операциях.
- Очередь `notification.new-review` — payload `NotificationNewReviewJob`.
  Эмитится при создании отзыва (любого статуса). Для трека H.

### Deviations from spec (см. HANDOVER-track-I.md)

1. Поле `User.rating` / `User.reviewsCount` (Float / Int) уже существуют в
   `schema.prisma`. Имена отличаются от `ratingAvg`/`ratingCount` из ТЗ —
   используем существующие, миграция не требуется.
2. Флаг `moderation.reviewsRequireApproval` реализован через env
   `REVIEWS_REQUIRE_APPROVAL`, а не через поле в `ModerationConfig`. Перенос —
   следующий шаг (требует [contract-change] для prisma).
3. Имена очередей `review.rating-recalc` / `notification.new-review` живут в
   модуле reviews, а не в общем `@avto05/types/queues.ts`, чтобы не править
   shared-файл вне списка разрешённых.
