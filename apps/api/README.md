# @avto05/api

REST API Avto05.ru на NestJS 10 + Fastify. Контракты — `@avto05/validators` (Zod + OpenAPI). DB — `@avto05/db` (Prisma).

## Запуск

```bash
pnpm --filter @avto05/api dev
# Nest стартует на http://localhost:4000, префикс /v1
```

Сборка/прод:

```bash
pnpm --filter @avto05/api build
pnpm --filter @avto05/api start
```

## ENV

Скопируй `.env.example` в `.env` (или используй корневой `.env`). На старте API парсит env через Zod (`src/config/env.ts`) и падает с детальным сообщением, если что-то невалидно.

| Переменная                  | Дефолт                | Назначение                                                                  |
| --------------------------- | --------------------- | --------------------------------------------------------------------------- |
| `NODE_ENV`                  | `development`         | Режим                                                                       |
| `PORT`                      | `4000`                | HTTP-порт                                                                   |
| `HOST`                      | `0.0.0.0`             | bind                                                                        |
| `CORS_ORIGIN`               | (`true` в dev)        | CSV или одиночный origin                                                    |
| `DATABASE_URL`              | —                     | Postgres                                                                    |
| `REDIS_URL`                 | `redis://localhost:6379` | Redis (используется auth/captcha/queues)                                  |
| `JWT_SECRET`                | (dev-stub)            | Подпись access-токенов, ≥32 байт                                            |
| `JWT_REFRESH_SECRET`        | (dev-stub)            | Подпись refresh-токенов, ≥32 байт                                           |
| `JWT_ACCESS_TTL`            | `15m`                 | TTL access                                                                  |
| `JWT_REFRESH_TTL`           | `30d`                 | TTL refresh                                                                 |
| `SMTP_HOST/PORT/...`        | MailHog               | Используется когда `UNISENDER_GO_API_KEY` пуст                              |
| `UNISENDER_GO_API_KEY`      | (пусто = SMTP-fallback) | В prod — обязателен                                                       |
| `AUTH_CAPTCHA_SECRET`       | (dev default)         | HMAC-секрет slider-CAPTCHA; в prod — обязателен                           |
| `NEXT_PUBLIC_SITE_URL`      | `http://localhost:3000` | Используется в письмах (verify/reset URL)                                 |
| `WORKER_INLINE`             | `1`                   | Регистрировать BullMQ processor'ы в API. Когда трек C поднимет `apps/worker` — выставить `0`. |
| `LOG_LEVEL`                 | `info`                | pino level                                                                  |

## Эндпоинты

### Public auth

- `POST /v1/auth/register` — `{ email, password, captchaToken, name? }` → `{ userId, emailVerificationRequired: true }`. Шлёт письмо подтверждения (24ч). Аккаунт создаётся в `PENDING_EMAIL`; сессия выдаётся после входа.
- `POST /v1/auth/login` — `{ email, password, captchaToken }` → `LoginResponse`.
- `POST /v1/auth/refresh` — refresh из cookie `avto05_rt` (web) **или** из body `{ refreshToken }` (mobile). Ротация + reuse-detection. → `RefreshResponse`.
- `POST /v1/auth/email/verify` — `{ token }` → `200 { ok: true }`.
- `POST /v1/auth/email/resend` — `{ email, captchaToken }` (always returns 200, не разглашает существование email).
- `POST /v1/auth/password/forgot` — `{ email, captchaToken }` (always returns 200).
- `POST /v1/auth/password/reset` — `{ token, newPassword }` (одноразовая, инвалидирует все сессии).

### Authenticated

- `POST /v1/auth/logout` — инвалидирует refresh, чистит cookie.
- `POST /v1/auth/password/change` — `{ currentPassword, newPassword }`. Инвалидирует все сессии.
- `GET /v1/auth/me` — `UserPrivate`.

### Поведение cookie (web vs mobile)

`X-Client: web` (или Sec-Fetch-Site / Origin = avto05.ru/localhost) → API ставит HttpOnly+Secure(prod)+SameSite=Lax cookie `avto05_rt`. В body всё равно возвращается `refreshToken` — mobile/CLI его читают, web игнорирует. На logout cookie очищается.

### Утилиты

- `GET /v1/health`, `GET /v1/ready`, `GET /docs`, `GET /openapi.json`.

## Очереди (BullMQ)

`mail`, `mx-check`, `whatsapp-otp` — поднимаются в API, если `WORKER_INLINE=1`. Когда трек C смерджит `apps/worker`, флаг сбрасывается, и API становится только producer'ом.

## Что НЕ реализовано в треке A1+A2

- A3 captcha → одноразовый slider challenge через `AUTH_CAPTCHA_SECRET`; позиция проверяется на API и токен нельзя повторно использовать (срабатывает в сервисе при register/login/forgot/resend).
- A4 mailer → SMTP-адаптер активен в dev (MailHog), UniSender Go-адаптер написан, переключение по env. Шаблоны: verify, reset, password-changed.
- A5 `/me` PATCH/avatar/email-change — ещё не сделано (в A5).
- A7 rate-limit → не подключён (будет через `@nestjs/throttler` + Redis storage).
- A8 verification (WhatsApp) — отдельный модуль.
- A6 web-страницы — отдельный PR.

## Тесты

```bash
pnpm --filter @avto05/api test       # vitest (unit)
```

Покрытие сейчас: `password.service`, `token-hasher`, `cookie/refreshCookieOptions/isWebClient`, `mailer/templates`. E2E на регистрацию/логин/refresh — в следующем PR трека (после поднятия dev-БД через `infra/compose/dev.yml`).
