# CHANGELOG — worker BullMQ connection audit

Дата: 2026-05-01
Трек: pre-flight задача Phase 3 (WORKER-1), перед треками L/N/O.

## Что было

В `apps/worker` (standalone процесс) все 13 BullMQ-Worker'ов получали
shared ioredis-singleton из `apps/worker/src/main.ts:33`:

```
const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null, ... });
...
createListingImageWorker({ redis, ... });   // worker.connection = shared
createReviewRatingWorker({ redis, ... });   // same
// + 11 других процессоров
```

Это тот же anti-pattern, который трек A Phase 3 (#4b cleanup) устранил
в `apps/api/src/common/queue/queue.module.ts`: BullMQ Worker блокирующе
ждёт jobs (BRPOPLPUSH); после первого blocking call subscriber на
`bull:*:events` ломается, и Worker подбирает ровно один job, потом
зависает. В dev это маскировалось `WORKER_INLINE=1`, но в prod
standalone worker лёг бы под нагрузкой.

## Что стало

1. Создана фабрика `apps/worker/src/queue/worker-connection.ts`
   (`createWorkerConnectionRegistry(REDIS_URL)` → `{ create(), closeAll() }`),
   зеркально api'шной `createWorkerConnection()` из `queue.module.ts:67-86`.
   - `maxRetriesPerRequest: null` — обязательно для BullMQ 5.x.
   - `redis.duplicate()` не используется (нестабильно с pub/sub под
     bullmq 5.x, подтверждено agent A).
2. Все 13 Worker-фабрик получили опциональный `createWorkerConnection?: () => Redis`
   в Deps и используют его для `new Worker({ connection, ... })`.
   Fallback на `deps.redis` сохранён, чтобы inline-host'ы apps/api
   (которые шарят `REDIS` Nest-singleton) продолжали компилироваться
   без изменений. Пока там стоит fallback = unchanged behaviour.
3. `apps/worker/src/main.ts` инстанцирует `workerConnections` и передаёт
   `createWorkerConnection: () => workerConnections.create()` во все
   процессорные фабрики. Shutdown дополнен `workerConnections.closeAll()`
   после закрытия Worker'ов.
4. Интеграционный тест `test/integration/search-reindex.spec.ts` и
   `scripts/smoke-reindex.ts` обновлены — теперь используют фабрику
   (регрессионное покрытие фикса).
5. Новый runtime-smoke `scripts/smoke-worker-audit.ts`: ставит 8 job'ов
   подряд в `review.rating-recalc`, Worker запускается через стандартную
   фабрику `createReviewRatingWorker`, проверяется >=5 processed
   consecutively без зависания. PASS: 8/8 за ~100 мс.

## Контракты

Нет публичных изменений. `createWorkerConnection` — опциональное поле
в Deps (default = fallback на shared). Всё, что экспортировалось из
`@avto05/worker/processors/*`, сохраняет обратную совместимость.

## Гейты

| Гейт                                                | Статус      |
| --------------------------------------------------- | ----------- |
| `pnpm --filter @avto05/worker typecheck`            | ✅ green    |
| `pnpm --filter @avto05/worker lint`                 | ✅ green    |
| `pnpm --filter @avto05/worker test` (24/24)         | ✅ green    |
| `pnpm --filter @avto05/worker test:integration`     | ✅ green 2/2 |
| Runtime smoke (`scripts/smoke-worker-audit.ts`)     | ✅ 8/8 jobs  |

`test:integration/search-reindex.spec.ts` от трека D остался зелёным
(регрессия-чек подтверждает отсутствие поломки search-reindex логики).

## Затронутые файлы

### Добавлено
- `apps/worker/src/queue/worker-connection.ts`
- `apps/worker/scripts/smoke-worker-audit.ts`

### Изменено (Deps + connection of Worker)
- `apps/worker/src/main.ts`
- `apps/worker/src/processors/listing-image.processor.ts`
- `apps/worker/src/processors/listing-expire.processor.ts`
- `apps/worker/src/processors/review-rating.processor.ts`
- `apps/worker/src/processors/search-reindex.processor.ts`
- `apps/worker/src/processors/billing/payment-applied.processor.ts`
- `apps/worker/src/processors/notifications/index.ts`
- `apps/worker/src/processors/notifications/email.processor.ts`
- `apps/worker/src/processors/notifications/events.processor.ts`
- `apps/worker/src/processors/notifications/push.processor.ts`
- `apps/worker/src/processors/notifications/telegram.processor.ts`
- `apps/worker/src/processors/notifications/whatsapp.processor.ts`
- `apps/worker/src/processors/antifraud/index.ts`
- `apps/worker/src/processors/antifraud/phash.processor.ts`
- `apps/worker/src/processors/antifraud/text.processor.ts`
- `apps/worker/src/processors/antifraud/scoring.processor.ts`
- `apps/worker/test/integration/search-reindex.spec.ts`
- `apps/worker/scripts/smoke-reindex.ts`
