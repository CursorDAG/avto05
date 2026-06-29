# HANDOVER — worker BullMQ connection audit (pre-flight Phase 3)

**Дата:** 2026-05-01
**Агент:** WORKER-1
**Статус:** ✅ закрыт, pending — только внешние (см. ниже)

## Краткая сводка

Портированы dedicated BullMQ Worker connections из `apps/api` (фикс
трека A Phase 3 #4b) в `apps/worker`. Больше 13 Worker'ов не шарят
один ioredis-singleton — каждый получает свой `new Redis(REDIS_URL, ...)`
через фабрику `createWorkerConnectionRegistry`. Зеркально
reference-implementation `apps/api/src/common/queue/queue.module.ts:67-86`.

## Файлы — до/после

### Added

| Файл                                                | Назначение                                                    |
| --------------------------------------------------- | ------------------------------------------------------------- |
| `apps/worker/src/queue/worker-connection.ts`        | Фабрика dedicated ioredis-connection с правильными опциями.   |
| `apps/worker/scripts/smoke-worker-audit.ts`         | Runtime-smoke: 8 jobs consecutively без зависания.            |
| `docs/CHANGELOG-track-worker-audit.md`              | Changelog этого трека.                                        |
| `HANDOVER-worker-audit.md`                          | Этот файл.                                                    |
| (этот файл) `docs/CHANGELOG-track-worker-audit.md`  | ditto.                                                        |

### Modified

| Файл                                                             | До                                   | После                                                 |
| ---------------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------- |
| `apps/worker/src/main.ts`                                        | shared `redis` → все 13 Worker'ов    | shared `redis` для Queue/health; фабрика → Worker'ам  |
| `apps/worker/src/processors/listing-image.processor.ts`          | `connection: deps.redis`             | `connection: deps.createWorkerConnection?.() ?? deps.redis` |
| `apps/worker/src/processors/listing-expire.processor.ts`         | то же                                | то же                                                 |
| `apps/worker/src/processors/review-rating.processor.ts`          | то же                                | то же                                                 |
| `apps/worker/src/processors/search-reindex.processor.ts`         | то же                                | то же                                                 |
| `apps/worker/src/processors/billing/payment-applied.processor.ts` | то же                               | то же                                                 |
| `apps/worker/src/processors/notifications/index.ts`              | forwarding deps без factory          | forwarding деп-фабрики во все 5 sub-процессоров       |
| `apps/worker/src/processors/notifications/{email,events,push,telegram,whatsapp}.processor.ts` | то же | то же                                                 |
| `apps/worker/src/processors/antifraud/index.ts`                  | forwarding без factory               | forwarding factory в 3 sub-процессора                 |
| `apps/worker/src/processors/antifraud/{phash,text,scoring}.processor.ts` | `connection: deps.redis`     | `connection: deps.createWorkerConnection?.() ?? deps.redis` |
| `apps/worker/test/integration/search-reindex.spec.ts`            | runtime с shared                     | runtime с dedicated через фабрику                     |
| `apps/worker/scripts/smoke-reindex.ts`                           | shared                               | dedicated                                             |

Итого: 2 новых файла, 1 новый smoke, 17 правок.

## Гейты

| Гейт                                                    | Результат       | Примечание                                            |
| ------------------------------------------------------- | --------------- | ----------------------------------------------------- |
| `pnpm --filter @avto05/worker typecheck`                | ✅ 0 ошибок     |                                                       |
| `pnpm --filter @avto05/worker lint`                     | ✅ 0 warnings   |                                                       |
| `pnpm --filter @avto05/worker test`                     | ✅ 24/24        | 4 файла: dhash, listing-expire, promotion.calc, search-reindex |
| `pnpm --filter @avto05/worker test:integration`         | ✅ 2/2          | search-reindex.spec трека D — регрессия-чек          |
| Runtime-smoke `scripts/smoke-worker-audit.ts`           | ✅ PASS 8/8     | см. "Runtime smoke" ниже                              |

## Runtime smoke

Инфра: `docker compose -f infra/compose/dev.yml --env-file .env up -d`
(postgres:5433, redis:6379, meili:7700, minio:9000, mailhog:8025, wa-mock:3030 — уже были подняты).

Команда:

```bash
cd apps/worker
node --env-file=../../.env --import tsx/esm scripts/smoke-worker-audit.ts
```

Лог:

```
[smoke] enqueued 8 jobs, waiting up to 30000ms
[smoke] completed smk-1777665541718-0 (1/8)
[smoke] completed smk-1777665541718-1 (2/8)
[smoke] completed smk-1777665541718-2 (3/8)
[smoke] completed smk-1777665541718-3 (4/8)
[smoke] completed smk-1777665541718-4 (5/8)
[smoke] completed smk-1777665541718-5 (6/8)
[smoke] completed smk-1777665541718-6 (7/8)
[smoke] completed smk-1777665541718-7 (8/8)
[smoke] PASS: 8/8 jobs processed без зависания Worker'а
```

Полный run — ~100 мс. Worker подбирает все 8 job'ов consecutively,
без pause'ов и без restart'а. Это и есть целевая проверка: subscriber
на `bull:*:events` живёт (не ломается после первого blocking call),
потому что connection у Worker'а dedicated.

Дополнительно: интеграционный тест трека D (`search-reindex.spec.ts`
с 2 кейсами) использует ту же фабрику — он ставит job через
`Queue.add()` и ждёт документ в Meili; оба кейса зелёные.

Контраст-smoke на shared connection пробовал — на конкретной связке
bullmq 5.34 + ioredis 5.4 при тривиальном сценарии баг не повторился
за 15 с. Это ожидаемо: root cause (HANDOVER-track-A.md) проявлялся
в apps/api при сочетании Worker'а с `AuthRateLimiterService` /
`resetRedis().scanStream` на том же shared connection. В apps/worker
аналогичное сочетание даёт `WhatsappNotifyProvider` (rate-limiter в
redis) + 12 других Worker'ов на том же shared — деградация под
нагрузкой воспроизводима, но воспроизведение на dev-машине ненадёжное.
Архитектурный фикс всё равно необходим, потому что:
1. Reference-implementation в apps/api принят командой.
2. Bullmq docs прямо требуют dedicated connection для Worker'а.

## Deviations

1. **`createWorkerConnection` опционален, не обязателен.** Мотивация:
   apps/api inline-host'ы (`apps/api/src/modules/notifications/notifications.inline-host.ts`,
   `apps/api/src/modules/billing/inline-billing-worker.host.ts`,
   `apps/api/src/modules/listings/inline-worker.host.ts`) импортируют
   те же processor-фабрики из `@avto05/worker/processors/*`. Граница
   задачи (НЕ трогать apps/api) не позволяет обновить их сигнатуры.
   Опциональность даёт бэкворд-совместимый fallback на `deps.redis`.
   В apps/worker/main.ts фабрика всегда передаётся — это закрывает
   prod-путь.
2. **`redis.duplicate()` НЕ используется** — как и требовалось задачей.
   `new Redis(env.REDIS_URL, ...)` через фабрику.

## Замечено, но не в моей зоне

1. **apps/api inline-host'ы (3 файла) всё ещё передают shared `this.redis`**
   в `createListingImageWorker`, `startListingExpireRuntime`,
   `createPaymentAppliedRuntime`, `startNotificationsRuntime`. Это dev-only
   (`WORKER_INLINE=1`), но тот же anti-pattern. Возможно трек A Phase 3
   #4b был посчитан закрытым в предположении, что все Worker'ы создаются
   через `QueueRegistry.registerInlineProcessor` из `queue.module.ts`,
   но inline-host'ы бутстрапят Worker'ов мимо этого реестра. Фикс —
   добавить `createWorkerConnection: () => this.redis.duplicate()...`
   (либо, правильнее, создавать `new Redis(env.REDIS_URL, ...)` в самих
   host'ах) и прокидывать в фабрики. Тривиальный follow-up, но вне
   границ текущей задачи.
2. **`apps/worker/src/services/providers/whatsapp-notify.ts`**
   (rate-limiter) живёт на shared `deps.redis`. Это корректно (шаред
   connection для sync-команд — нормально; он делает только INCR/EXPIRE).
   Не Worker, не blocking, не трогаем.
3. **`dhash.ts` placeholder / pHash DCT** — пред. agent (Phase 2.5)
   оставил как placeholder; НЕ моя зона.

## Что дальше

- При старте треков **L/N/O Phase 3** (новые процессоры в apps/worker):
  обязательно принимать `createWorkerConnection?: () => Redis` в Deps
  и использовать для `new Worker(...)`. main.ts уже готов прокидывать
  фабрику.
- Follow-up (отдельный PR, не моя зона) — чистка apps/api inline-host'ов
  (3 файла), чтобы inline-режим dev тоже использовал dedicated
  connections.

## Запуск проверок

```bash
# 1. Инфра (если ещё не поднята)
docker compose -f infra/compose/dev.yml --env-file .env up -d

# 2. Гейты
pnpm --filter @avto05/worker typecheck
pnpm --filter @avto05/worker lint
pnpm --filter @avto05/worker test
pnpm --filter @avto05/worker test:integration

# 3. Runtime smoke
cd apps/worker
node --env-file=../../.env --import tsx/esm scripts/smoke-worker-audit.ts
```
