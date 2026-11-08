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
| `MFA_SECRET_KEY`            | (dev default)         | AES-256-GCM ключ для TOTP-секретов, ≥32 символов; в prod — обязателен     |
| `NEXT_PUBLIC_SITE_URL`      | `http://localhost:3000` | Используется в письмах (verify/reset URL)                                 |
| `WORKER_INLINE`             | `1`                   | Регистрировать BullMQ processor'ы в API. Когда трек C поднимет `apps/worker` — выставить `0`. |
| `VAPID_PUBLIC_KEY`          | —                     | [track-H] публичный ключ Web Push для `GET /v1/notifications/web-push/public-key`; legacy-алиас `WEB_PUSH_VAPID_PUBLIC` |
| `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | — / `mailto:avto05@3k.su` | [track-H] нужны только при `WORKER_INLINE=1` (push worker в процессе API) |
| `LOG_LEVEL`                 | `info`                | pino level                                                                  |
| `THROTTLE_TRUST_PROXY`      | `0`                   | Доверять `X-Forwarded-For` (за прод-прокси — `1`)                          |
| `THROTTLE_DEFAULT_LIMIT`    | `600` / dev `6000`    | Глобальный rate-limit, запросов в минуту                                    |

### Rate limits из env

Лимиты `@Throttle`-декораторов и `AuthRateLimiterService` читаются из env
(`src/common/throttle/rate-limit.ts`, `src/modules/auth/auth-rate-limiter.service.ts`),
TTL окон при этом фиксированы в коде. Дефолты — прод-пороги; в `NODE_ENV=development`
они мягче (в 10 раз), чтобы e2e и ручные прогоны не упирались в 5/час. Явно
заданная переменная перекрывает оба дефолта.

| Переменная | prod / dev | Что ограничивает |
| --- | --- | --- |
| `THROTTLE_DEFAULT_LIMIT` | 600 / 6000 в мин | всё, что не переопределено (per user/IP) |
| `LISTING_CREATE_LIMIT` | 30 / 300 в день | `POST /v1/listings` |
| `LISTING_SUBMIT_LIMIT` | 5 / 50 в час | `POST /v1/listings/:id/submit` |
| `LISTING_CONTACT_REVEAL_LIMIT` | 30 / 300 в час | `POST /v1/listings/:id/contact-reveal` |
| `LISTING_PHOTO_PRESIGN_PER_HOUR` | 60 / 600 в час | `POST /v1/listings/:id/photos/upload-url` |
| `AVATAR_PRESIGN_PER_HOUR` | 10 / 100 в час | `/me/avatar/upload-url` (per user) |
| `REVIEW_CREATE_LIMIT` | 5 / 50 в час | `POST /v1/users/:id/reviews` |
| `REVIEW_REPLY_LIMIT` | 30 / 300 в час | `POST /v1/reviews/:id/reply` |
| `REPORT_CREATE_LIMIT` | 10 / 100 в мин | `/v1/report/*` |
| `CONVERSATION_MESSAGE_LIMIT` | 60 / 600 в мин | `POST /v1/conversations/:id/messages` |
| `VEHICLE_REPORT_LIMIT` | 10 / 100 в мин | `GET /v1/vehicle/report/:vin` |
| `GIBDD_LIMIT` | 30 / 300 в мин | `GET /v1/gibdd/:vin/links` |
| `VIN_OCR_LIMIT` | 30 / 300 в мин | `POST /v1/vin/recognize` |
| `BILLING_LIMIT` | 30 / 300 в час | создание заказа в `/v1/billing` |
| `AUTH_REGISTER_LIMIT` | 5 / 100 в час | register: попыток с одного IP |
| `AUTH_LOGIN_LIMIT` | 5 / 100 в час | login: попыток с одного IP |
| `AUTH_FORGOT_LIMIT` | 5 / 100 в час | password/forgot: попыток с одного IP |
| `AUTH_RESEND_LIMIT` | 5 / 100 в час | email/resend: попыток с одного IP |
| `AUTH_EMAIL_CHANGE_LIMIT` | 5 / 100 в час | смена email: попыток с одного IP |
| `AUTH_AVATAR_UPLOAD_LIMIT` | 30 / 300 в час | avatar upload-url: попыток с одного IP |
| `AUTH_PHONE_VERIFY_LIMIT` | 20 / 200 в час | старт/повтор phone-verify с одного IP |
| `AUTH_MFA_LIMIT` | 20 / 200 в 5 мин | попытки ввода кода MFA с одного IP |

Email-счётчики (`20/день` для register/login/forgot, `5/день` для resend и
email-change) фиксированы в коде: они считают по identity, а не по IP.

Сбросить счётчики в dev: `docker exec avto05-redis redis-cli --scan --pattern 'auth:rl:*'`
(и `'throttle:*'`) → `redis-cli del`.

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

### MFA (TOTP)

- `GET /v1/me/mfa` — статус второго фактора.
- `POST /v1/me/mfa/setup` → `{ secret, otpauthUrl }` (секрет шифруется в БД).
- `POST /v1/me/mfa/enable` `{ code }` → `{ recoveryCodes }` (10 кодов, один раз).
- `POST /v1/me/mfa/disable` `{ password, code }`.
- Смена роли (`PATCH /v1/admin/users/:id/role`) требует заголовок `x-mfa-code`:
  у актора должна быть включена MFA.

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
- A7 rate-limit → `@nestjs/throttler` + Redis storage; пороги из env (см. «Rate limits из env»).
- A8 verification (WhatsApp) — отдельный модуль.
- A6 web-страницы — отдельный PR.

## Тесты

```bash
pnpm --filter @avto05/api test       # vitest (unit)
```

Покрытие сейчас: `password.service`, `token-hasher`, `cookie/refreshCookieOptions/isWebClient`, `mailer/templates`. E2E на регистрацию/логин/refresh — в следующем PR трека (после поднятия dev-БД через `infra/compose/dev.yml`).
