# HANDOVER — Track A Phase 3 (auth hardening, #4b cleanup)

**Дата:** 2026-05-01
**Предшественник:** Phase 2.5 (foundation hot-fix), pending #4b
**Статус:** ✅ закрыт полностью, pending нет

## Что было

После закрытия Phase 2.5 #4 (`EmailEvent` / `TABLES_TO_TRUNCATE`) выяснилось, что 5 integration-спеков трека A в `apps/api/test/integration/` падают:

| Спек | До |
|------|----|
| `email-change.spec.ts` | 3/3 fail |
| `verification-smoke.spec.ts` | 3/3 fail |
| `password-reset.spec.ts` | 1/3 fail (full cycle) |
| `login-rate-limit.spec.ts` | 1/2 fail (5 неудач + 6-я → 429) |
| `register-full-cycle.spec.ts` | 1/3 fail (full cycle) |

Hypothesis из задания (drive-by init-order в `main.ts` мог часть уже починить) — НЕ подтвердилась. Ничего не починилось drive-by. Корни были другие.

## Таблица фиксов

| Файл | До | После | Корневая причина | Как починено |
|------|----|----|------|------|
| `email-change.spec.ts` (3) | падал на 422 от Zod-pipe | ✅ 3/3 | `@UsePipes` + `@CurrentUser` (param decorator): pipe валидировал user object против body schema | `ZodValidationPipe` пропускает не-body параметры (`metadata.type !== 'body'`) |
| `verification-smoke.spec.ts` (3) | то же 422 | ✅ 3/3 | то же — `@CurrentUser` в `verification.controller.ts` | тот же pipe-фикс |
| `password-reset.spec.ts` (1) | "verify email not received" | ✅ 3/3 | race: BullMQ inline-worker не успевает обработать job до проверки mailbox | `TestMailbox.waitForMail()` (polling 6s) + dedicated Worker connections + `waitForWorkersReady()` |
| `login-rate-limit.spec.ts` (subtest 1) | 5-я попытка login возвращала 401 (а не было 6) | ✅ 2/2 | helper.registerAndVerify делал успешный login → инкрементировал login rate-limit; в for-цикле счётчик переваливал через лимит на 5-й | `AuthRateLimiterService.reset()` + сброс на успешном login в `auth.service.ts` (стандартное поведение rate-limiter) |
| `register-full-cycle.spec.ts` (subtest 1) | "expected mail to be defined" | ✅ 3/3 | race на доставку письма после POST /auth/register | `mailbox.latestTo` → `mailbox.waitForMail` |

Параллельно с этим закрыты root cause'ы доставки писем (без них любой spec, использующий `registerAndVerify`, флакал):

- BullMQ Worker'ы шарили `ioredis` singleton с rate-limiter / antifraud / `resetRedis().scanStream` — после первого blocking call connection терял pub/sub на `bull:*:events`, и Worker подбирал ровно один job, потом висел. Дал каждому Worker'у dedicated ioredis из `REDIS_URL`. `redis.duplicate()` — отдельная гнильца в bullmq 5.x, тоже не работает.
- `resetRedis()` делал `FLUSHDB` — это валило BullMQ Worker'ам state между тестами. Теперь scan+del всего, кроме `bull:*`.
- После `app.init()` Worker'ы lazy-connect; первый job попадал в wait-state до их connection. Добавил `QueueRegistry.waitForWorkersReady()` и зову его в `createTestApp`.

## Изменённые файлы

**Production-код (Track A зона):**
- `apps/api/src/common/pipes/zod-validation.pipe.ts` — pipe пропускает не-body параметры (главный root cause: 6 из 9 фейлов).
- `apps/api/src/modules/auth/auth-rate-limiter.service.ts` — добавлен метод `reset()`.
- `apps/api/src/modules/auth/auth.service.ts` — `await this.rateLimiter.reset('login', ...)` после успешного login.
- `apps/api/src/modules/mailer/mailer.service.ts` — jobId с дефисами вместо `:`. Phase 2.5 #3 этот файл пропустила.

**Shared-инфраструктура (помечено в CHANGELOG, без inline-маркера, но локально):**
- `apps/api/src/common/queue/queue.module.ts` — dedicated ioredis connections для каждого Worker'а; `waitForWorkersReady()`; clean teardown.

**Тестовая инфра:**
- `apps/api/test/integration/lib/test-app.ts` — `resetRedis()` сохраняет `bull:*`; добавлен `waitForWorkersReady` после `app.init()`.
- `apps/api/test/integration/lib/test-mailer.ts` — `TestMailbox.waitForMail(to, template, 6000)` polling 25ms.
- `apps/api/test/integration/lib/helpers.ts` — `registerAndVerify` использует `waitForMail`.
- `apps/api/test/integration/lib/setup-env.ts` — глушим pre-existing rejection `Connection is closed.` от ioredis на teardown bullmq Worker'ов.
- `apps/api/test/integration/email-change.spec.ts` — `latestTo` → `waitForMail` (3 места).
- `apps/api/test/integration/password-reset.spec.ts` — `latestTo` → `waitForMail` (2 места). Negative-case на 90 (письма быть НЕ должно) оставлен как `latestTo`.
- `apps/api/test/integration/register-full-cycle.spec.ts` — `latestTo` → `waitForMail`.
- `apps/api/test/integration/verification-smoke.spec.ts` — `latestTo` → `waitForMail`.
- `apps/api/test/notifications/mappers-and-listener.spec.ts` — 4 dedupeKey'я (`chat:msg:` → `chat-msg-`, `review:new:` → `review-new-`, `billing:success:` → `billing-success-`, `billing:failed:` → `billing-failed-`). Pre-existing рассинхрон с кодом Phase 2.5 #3.

## Deviations

Изменений в публичных контрактах НЕТ. Перечислю edge-case'ы:

1. **`AuthRateLimiterService.reset` + сброс на успешном login** — это behavior change, но не контракт-change. Response shape остаётся `LoginResponse`. Семантика стала корректной (стандартный auth rate-limiter сбрасывает счётчик на успешной identity); прежняя реализация делала login-rate-limit бессмысленным после первого успешного входа (всё равно бы сброс по TTL через час). Тест `login-rate-limit.spec.ts subtest 1` неявно опирался на этот sane-default. Я НЕ менял тест — починил production-код.

2. **`ZodValidationPipe` теперь молчаливо пропускает не-body параметры.** Это правильное поведение в Nest при `@UsePipes(globalPipe)` + custom param decorators, и оно соответствует тому, как зарегистрирован pipe в `auth.controller.ts` (там `@Req`, который Nest сам не вызывает с pipe). До фикса pipe ломался на любом контроллере с `@CurrentUser` (это было 4 эндпойнта в `users.controller.ts` и 3 в `verification.controller.ts`). Теперь они работают.

3. **`TestMailbox.waitForMail(timeoutMs=6000)`** — polling-таймаут 6s. Это влияет только на test-infra. Использовано в 8 местах в спеках.

4. **`docs/AGENT_GUIDE §17b.5` (BullMQ jobId без `:`)** — в bullmq 5.76 валидация на `:` присутствует (`Custom Id cannot contain :` в `job.js:1039`), но **не блокирует add** в моих экспериментах (видимо, проверка ослаблена в этой версии). Фикс в `mailer.service.ts` сделан превентивно, для согласованности с остальной шиной.

## Гейты

```
pnpm --filter @avto05/api typecheck       — 0 ошибок
pnpm --filter @avto05/api lint             — 0 предупреждений
pnpm --filter @avto05/api test             — 161/161 (27 файлов)
pnpm --filter @avto05/api test:integration — 37/37 (9 файлов)
```

Всё зелёное на:
- 3 ранее зелёных integration spec'а (`bootstrap`, `antifraud-bootstrap`, `billing-webhook`, `reviews-bootstrap`) — не сломал.
- 5 ранее красных (`email-change`, `verification-smoke`, `password-reset`, `login-rate-limit`, `register-full-cycle`) — все зелёные.

## Pending

Нет. #4b закрыт полностью.

## Заметки на будущее

- BullMQ Worker'ам нужен **dedicated** ioredis connection. Шарить с любым sync-командным connection'ом нельзя (теряется pub/sub на events). Это применимо и к `apps/worker` (трек C/D Phase 3) — если там такой же паттерн, нужно проверить. У меня в коде Worker'ов отдельный connection теперь дефолтный для api, у worker-app проверь самостоятельно.
- Когда `@UsePipes(zodPipe(SchemaX))` на роуте и есть `@CurrentUser`/`@Req`/etc.: до фикса этой сессии pipe ломал всё на не-body параметрах. После фикса — работает корректно. Если кто-то напишет роут с `@Param`-параметрами и `@UsePipes(zodPipe(BodySchema))`, params теперь тоже пропускаются — тестов на это нет; если возникнет нужда валидировать params Zod'ом, добавляйте per-parameter pipe (`@Param('id', new ZodValidationPipe({ schema: ParamIdSchema }))`).
- В integration-тестах `resetRedis()` теперь сохраняет `bull:*`. Если кто-то добавит тест, который полагается на полный `FLUSHDB` (например, проверка отсутствия каких-нибудь meta-ключей) — придётся написать `redis.flushdb()` явно или сделать дополнительный helper.
