# integration/ — HTTP-интеграционные тесты Track A

Поднимают реальный Nest+Fastify через `Test.createTestingModule` с overrides:

- `MAILER_ADAPTER` → `TestMailerAdapter` (письма в `TestMailbox`, токены извлекаются regex'ом из html/text)
- `GreenApiService` → in-memory spy (захват вызовов, опциональный `failNext` для теста email-fallback)

Captcha в интеграционных тестах использует dev-токен и не обращается к внешнему сервису.

## Требования к инфре

- **Postgres** по `DATABASE_URL` (или `INTEGRATION_DATABASE_URL`) с применёнными миграциями `@avto05/db`.
- **Redis** по `REDIS_URL` (или `INTEGRATION_REDIS_URL`).

Если хотя бы один сервис недоступен — все 5 spec-файлов помечают свой `describe` как `skipped` (см. `lib/test-app.ts:shouldSkipIntegration`). CI не падает, но видно в репорте.

> **TODO (фаза 2):** заменить голый `DATABASE_URL` на testcontainers (`@testcontainers/postgresql` + `@testcontainers/redis`), чтобы CI не зависел от внешнего docker-compose. Сейчас допустимо: пользователь поднимает `infra/compose/dev.yml`, прогоняет тесты, оркестратор подхватит на CI этап позднее.

## Запуск

```bash
# Поднять стек
docker compose -f infra/compose/dev.yml --env-file .env up -d postgres redis

# Применить миграции (один раз)
pnpm --filter @avto05/db migrate:deploy

# Прогнать
pnpm --filter @avto05/api test:integration
```

## Покрытие

- `register-full-cycle.spec.ts` — register → email-verify → login → refresh rotation → reuse-detection → revoke chain.
- `password-reset.spec.ts` — forgot → reset → старые токены/пароль инвалидны → новый пароль работает; анти-enumeration.
- `login-rate-limit.spec.ts` — 5 неудачных login (один IP) → 6-я 429 + `Retry-After`.
- `email-change.spec.ts` — change → confirm → email обновлён, старые refresh инвалидны, notice на старый email; чужой токен → 401.
- `verification-smoke.spec.ts` — phone/start (GreenApi mock) → confirm → `RequireVerifiedPhoneGuard` пропускает; неверный код → attemptsLeft--; email-fallback при failNext=true.

## DB cleanup

Между тестами: `TRUNCATE "BlacklistEntry","DeviceFingerprint","FraudReport","ListingScore","Tariff","User" RESTART IDENTITY CASCADE` + `redis.flushdb()`. CASCADE автоматически чистит RefreshToken/OtpAttempt/VerifiedPhone/Listing/Conversation/Message/Review/Order/Notification/etc через FK от User и Tariff. Каталог (Brand/Model/.../Region/City) и `ModerationConfig` сидятся один раз и переживают reset.

## Ограничения / тех-долг

- Один `singleFork: true` пул — тесты НЕ параллельны (общий Postgres+Redis). Это компромисс ради простоты cleanup. Параллелизация требует отдельных схем/префиксов.
- `S3` (`AvatarService.createUploadUrl`) и `MeiliSearch` не покрыты здесь — вне трека A.
- `Throttler` глобальный — может задеть тесты, гоняющие много запросов подряд. Если упадут — добавить `THROTTLE_TRUST_PROXY=0` и расширить `resetRedis()`.
