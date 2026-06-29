# HANDOVER — Track I (Reviews & Trust)

**Дата:** 2026-05-01
**Статус:** I1..I4 реализованы, гейты зоны трека I — зелёные.

## [phase-2.5 #3] REMOVED: BullMQ `notification.new-review`

BullMQ-очередь `notification.new-review` и тип `NotificationNewReviewJob`
(`apps/api/src/modules/reviews/queue.ts`), а также метод
`ReviewQueueService.emitNewReviewNotification` **удалены**. Адаптер
`ReviewNotificationAdapter` (читал очередь и звал `NotificationProducer`)
тоже удалён вместе с `legacy-adapters.ts`.

Вместо очереди `ReviewsService.create()` теперь напрямую эмитит
in-process событие через EventEmitter2:

```ts
this.events.emit(NOTIFICATION_DOMAIN_EVENT, {
  type: 'review.created',
  payload: { reviewId, authorId, authorName, targetUserId, rating, type, conversationId?, createdAt },
});
```

Контракт payload'а 1:1 в `packages/validators/src/notifications.ts` →
`ReviewCreatedPayload`. Очередь `review.rating-recalc` (отдельная задача
пересчёта рейтинга) сохранена — это не уведомление, а внутренняя обработка.

---

## Гейты (запущены 2026-05-01)

| Команда | Результат |
|---|---|
| `pnpm --filter @avto05/validators typecheck` | OK |
| `pnpm --filter @avto05/api typecheck` | OK по файлам трека I; остаточные ошибки — `apps/api/src/modules/conversations/**` (трек G), **не моя зона** |
| `pnpm --filter @avto05/api lint` | OK по файлам трека I; warnings в `conversations.service.ts` про неиспользуемые `CHAT_MESSAGE_CREATED` / `ChatMessageCreatedEvent` — **не моя зона** (трек G) |
| `pnpm --filter @avto05/api test` | **129 / 129 PASS** (включая 18 моих: badges 7 + eligibility 7 + rating 4) |
| `pnpm --filter @avto05/web typecheck` | OK |
| `pnpm --filter @avto05/web lint` | OK (после автофикса import/order) |
| `pnpm --filter @avto05/web test` | 3 / 3 PASS |
| `pnpm --filter @avto05/admin typecheck` | OK |
| `pnpm --filter @avto05/admin lint` | OK |
| `pnpm --filter @avto05/worker typecheck` | OK |
| `pnpm --filter @avto05/worker lint` | OK |
| `pnpm --filter @avto05/worker test` | 19 / 19 PASS |

Остаточные ошибки чужих зон (для оркестратора):

- `apps/api/src/modules/conversations/conversations.service.ts:13` — unused import `CHAT_MESSAGE_CREATED`/`ChatMessageCreatedEvent`. Зона **трека G**.
- `apps/api/src/modules/conversations/conversations.service.ts:66` — unused `events` injected dep. Зона **трека G**.
- `apps/api/src/modules/conversations/__tests__/message-limit.spec.ts:109` — `Expected 6 arguments, but got 5`. Зона **трека G**.

Мой код в `apps/api/src/modules/reviews/**` ничего из этих файлов не импортирует и не зависит.

Интеграционный тест `apps/api/test/integration/reviews-bootstrap.spec.ts` — требует поднятой инфры (Postgres+Redis), запускается отдельно командой:

```bash
docker compose -f infra/compose/dev.yml --env-file .env up -d
pnpm --filter @avto05/api test:integration -- reviews-bootstrap
```

В этой сессии не запускал — оркестратору рекомендуется прогнать после старта Docker.

---

## ENV — добавлено

| Переменная | Дефолт | Описание |
|---|---|---|
| `REVIEWS_REQUIRE_APPROVAL` | `1` | `1` = новый Review создаётся в `PENDING`, попадает в `/v1/mod/reviews`. `0` = сразу `APPROVED`, рейтинг пересчитывается без участия модератора. |

`.env.example` обновлён, `apps/api/src/config/env.ts` валидирует через Zod
(`'0' | '1'` → boolean).

---

## Контракт `notification.new-review` (для трека H) — fixed

**Имя очереди — дословно: `notification.new-review`** (string-литерал в
`apps/api/src/modules/reviews/queue.ts`, экспорт `NOTIFICATION_NEW_REVIEW_QUEUE`).

- **Драйвер:** BullMQ.
- **Job name:** `'new-review'`.
- **Job ID:** `notify:new-review:<reviewId>` (для дедупликации повторных эмиссий).
- **Эмиссия:** на каждый успешно созданный отзыв — независимо от статуса
  (PENDING / APPROVED). Если флаг премодерации включён, payload отправляется
  в момент сохранения PENDING.

**Payload `NotificationNewReviewJob`:**

```ts
{
  reviewId: string;            // cuid2
  authorId: string;
  authorName: string;
  targetUserId: string;
  rating: number;              // 1..5 (int)
  type: 'BUYER_TO_SELLER' | 'SELLER_TO_BUYER';
  conversationId?: string;     // cuid2 | undefined — отсутствует, если отзыв «без привязки к диалогу»
  createdAt: string;           // ISO-8601 UTC
}
```

Расхождение трек H ↔ трек I в этом контракте недопустимо — менять только через
синхронный `[contract-change]` в обоих треках.

> Замечание: до 2026-05-01 в payload поле `conversationId` отсутствовало,
> добавлено по запросу H (см. п.3 ревью). Поле опциональное, чтобы не ломать
> уже зашедший в очередь job (если такой будет к моменту сборки H).

---

## Контракт `review.rating-recalc` (внутренний, потребитель — apps/worker)

**Имя очереди — дословно: `review.rating-recalc`** (экспорт
`REVIEW_RATING_RECALC_QUEUE`).

- **Job name:** `'recalc'`.
- **Job ID:** `review:<reviewId>:<reason>`.
- **Payload `ReviewRatingRecalcJob`:**
  ```ts
  {
    reviewId: string;
    targetUserId: string;
    reason: 'APPROVED' | 'REJECTED' | 'BACKFILL';
  }
  ```
- **Когда эмитится:**
  - `reason: 'APPROVED'` — при создании отзыва, если статус сразу `APPROVED`
    (флаг премодерации выключен), и при `POST /mod/reviews/:id/approve`.
  - `reason: 'REJECTED'` — при `POST /mod/reviews/:id/reject`, **только если
    предыдущий статус был `APPROVED`** (откат вклада в рейтинг).
- **Обработчик production:** `apps/worker/src/processors/review-rating.processor.ts`
  (подключён в `apps/worker/src/main.ts` маркером `// [track-I]`).
- **Обработчик dev/CI:** `apps/api/src/modules/reviews/inline-worker.host.ts`
  под `WORKER_INLINE=1`.

Обе реализации делают `prisma.$transaction` с пересчётом `User.rating` и
`User.reviewsCount` по всем `APPROVED` отзывам пользователя.

---

## Точка интеграции с треком G — Conversation

**Используется существующая модель `Conversation` из `schema.prisma`** без
изменений (поля `id`, `buyerId`, `sellerId`, FK на `User`). Eligibility
проверяется через прямой `prisma.conversation.findUnique` /
`prisma.conversation.findFirst` (см. `reviews.service.ts:115` и `:140`).

- При наличии `conversationId` — проверяется, что автор является участником
  (`buyerId === author.id || sellerId === author.id`), и что пара
  (author, target) совпадает с (buyer, seller) в любом из направлений.
- Без `conversationId` (BUYER_TO_SELLER / SELLER_TO_BUYER) — требуется
  существование **хотя бы одного** Conversation между автором и target в
  любом направлении. Если такого нет → 409 `conversation_required_for_buyer_review`.

Никаких локальных копий или альтернативных моделей чата я не заводил —
если трек G модифицирует `Conversation` (добавит поля, изменит FK),
существующие места `findUnique`/`findFirst` останутся валидными, пока
поля `id`, `buyerId`, `sellerId` сохраняются. Удаление любого из них —
breaking change для трека I.

---

## Контракт бейджей продавца (для трека F / web)

`GET /v1/users/:id` возвращает `UserPublicWithTrust`:

```ts
{
  id: string;
  name: string;
  avatarUrl: string | null;
  rating: number;             // среднее по APPROVED, 2 знака
  reviewsCount: number;       // count APPROVED
  isDealer: boolean;
  region: string | null;
  city: string | null;
  createdAt: string;
  badges: SellerBadgeDto[];
  ratingSummary: {
    average: number;
    count: number;
    distribution: Record<'1' | '2' | '3' | '4' | '5', number>;
  };
}
```

`SellerBadgeDto`:

```ts
{
  kind: 'VERIFIED' | 'DEALER' | 'TENURE';
  label: string;             // готовая ru-локализация
  detail?: string;
  since?: string;            // ISO для TENURE
  years?: number;            // для TENURE
}
```

Правила (источник: `computeSellerBadges` в `badges.service.ts`):

- **VERIFIED** — `verifiedPhones.count > 0` **И** `VerificationRequest.status === 'APPROVED'`.
- **DEALER** — `role === 'DEALER'` или `isDealer === true`.
- **TENURE** — `floor((now - createdAt) / 1y) >= 1`. Лейбл с правильной
  плюрализацией (`год` / `года` / `лет`).

---

## Pending `[contract-change]`

Принято оркестратором как «оформить отдельным PR при сведении треков»:

### CC-I-1 — Переименование `User.rating` / `reviewsCount` → `ratingAvg` / `ratingCount` (закрыт WONTFIX в Phase 2.5)

- **Контекст:** ТЗ I3 ссылалось на `User.ratingAvg` / `User.ratingCount`.
  В `schema.prisma` существуют функционально эквивалентные поля
  `User.rating` (Float, default 0) и `User.reviewsCount` (Int, default 0)
  (строки 170-171). Track-I переиспользует их без миграции.
- **Решение Phase 2.5:** WONTFIX. Спека (`docs/DATABASE.md`, `docs/API.md`)
  и схема согласованы на `rating` / `reviewsCount`. Переименование даст
  только косметический эффект и риск багов в маппере публичного DTO,
  в `computeSellerBadges`, в `apps/web` карточках продавца. См.
  `docs/CHANGELOG-phase-2.5.md` § «#7 — User.rating / reviewsCount».

### CC-I-2 — Перенос `REVIEWS_REQUIRE_APPROVAL` в `AdminConfig.moderation`

- **Контекст:** ТЗ I2 требовало хранить флаг в `AdminConfig.moderation.reviewsRequireApproval`.
  Модели `AdminConfig` в схеме нет (есть `ModerationConfig`, у неё нет такого
  поля). MVP-реализация — env. Это означает: модераторы **не могут переключить
  премодерацию runtime через админку** — только через перезапуск с другим env.
- **Затрагивает:**
  - `packages/db/prisma/schema.prisma` — заводим `model AdminConfig` (singleton)
    или добавляем `reviewsRequireApproval Boolean @default(true)` в
    `ModerationConfig`.
  - `apps/api/src/modules/reviews/reviews-config.service.ts` — `requireApproval()`
    читает из БД (с кэшем 30-60 сек, чтобы не молотить на каждый POST).
  - `apps/admin` — UI-переключатель в `Настройки → Модерация`.
  - `.env.example` — удалить `REVIEWS_REQUIRE_APPROVAL` (или оставить как
    «начальное значение» при первом сидинге AdminConfig).
- **Когда делать:** силами трека E или отдельным foundation-PR Фазы 2.5
  (общая модель `AdminConfig`).

### CC-I-3 — (опционально) Перенос имён очередей в `@avto05/types/queues.ts`

- **Контекст:** имена `review.rating-recalc` и `notification.new-review`
  живут в `apps/api/src/modules/reviews/queue.ts` и реплицированы в
  `apps/worker/src/processors/review-rating.processor.ts`. Чтобы не править
  shared-файл вне разрешённого списка.
- **Затрагивает:** `packages/types/src/queues.ts` — добавить ключи в
  объект `QUEUES`. Тривиальный merge.
- **Когда делать:** при общем сведении.

---

## Известные ограничения, выходящие за зону трека I

### Admin-сессия → API JWT bridge

`apps/admin/src/app/(protected)/reviews/page.tsx` — server actions
(`approve` / `reject`) сейчас вызывают `fetch` к API без `Authorization`-заголовка.
Admin-сессия в Phase 1 — это куки-snapshot пользователя
(`apps/admin/src/lib/session.ts`), а API ожидает Bearer-JWT через passport.

UI трека I готов и работает, как только трек E (или отдельный hot-fix Фазы 2)
добавит helper `adminApi(...)`, прокидывающий JWT. До тех пор страница
покажет «Очередь пуста» и кнопки approve/reject вернутся 401. **Не моя зона.**

### Потребитель `notification.new-review` отсутствует

Очередь будет копиться в Redis до момента поднятия трека H. В dev/CI это
безопасно (BullMQ хранит job-ы в Redis с настроенным TTL `removeOnFail`).
В prod — поднимется одновременно с H.

### OpenAPI-документ не обновлён

Не трогал `packages/validators/src/openapi.ts` (shared-файл вне списка
разрешённых). Новые эндпоинты `GET /users/:id`, `POST /mod/reviews/:id/approve`,
`POST /mod/reviews/:id/reject` пока не попадают в OpenAPI-документ. Имеющийся
`POST /mod/reviews/:id/decision` (с body `ModerateReviewRequest`) в openapi.ts
осталась — её можно либо удалить как дубликат, либо мой контроллер дополнить
обоим путям.

---

## Файлы

См. `docs/CHANGELOG-track-I.md` для полного списка добавленных и изменённых
файлов с маркерами `// [track-I]` в shared.
