# CHANGELOG — Трек A (Auth & Verification)

Все заметные изменения в треке A. Формат: Keep a Changelog. Семантические маркеры подзадач: A1..A8 из `docs/ROADMAP.md`.

## [Unreleased]

### Integration tests — финальный спринт перед закрытием трека

**Инфраструктура (`apps/api/test/integration/lib/`)**

- `test-app.ts` — `createTestApp()` поднимает реальный Nest+Fastify через `@nestjs/testing` с overrides: `MAILER_ADAPTER` → `TestMailerAdapter`, `GreenApiService` → in-memory spy. `shouldSkipIntegration()` пингует Postgres+Redis: если недоступны, все suite помечаются как `describe.skipIf(...)` — CI не падает, но факт пропуска виден в репорте.
- `test-mailer.ts` — `TestMailbox` с `latestTo(to, template)` и `extractToken(mail, paramName)` (regex по html/text). Полное покрытие шаблонов: письма проходят через настоящий `MailerService` → BullMQ → inline-worker → адаптер.
- `http.ts` — `http()` обёртка над `fastify.inject()`, парсит JSON-body и `set-cookie`. `bearer(token)` helper. Без supertest и без бинда порта.
- `helpers.ts` — `registerAndVerify(ctx)` shared helper (register → verify-email → login → возвращает пару токенов).
- `setup-env.ts` — `NODE_ENV=test`, dummy JWT_SECRET'ы, пустой `YANDEX_CAPTCHA_SECRET`/`UNISENDER_GO_API_KEY`.
- `vitest.integration.config.ts` — отдельный конфиг (`testTimeout: 60_000`, `singleFork: true`, `setupFiles`); скрипт `pnpm --filter @avto05/api test:integration`.
- `tsconfig.test.json` — для проверки типов test-файлов отдельно от build (rootDir `.`, includes `test/**`).
- Между тестами: `TRUNCATE "RefreshToken","OtpAttempt","VerifiedPhone","EmailEvent","User" RESTART IDENTITY CASCADE` + `redis.flushdb()`.

**5 spec-файлов, 14 тестов**

- `register-full-cycle.spec.ts` (3) — register → verify-email → login → refresh rotation → reuse со старым → 401 + chain revoked → новый refresh тоже 401; verify невалидным токеном → 400; повторный register → 409.
- `password-reset.spec.ts` (3) — forgot → reset с токеном → старый refresh 401 → старый пароль 401 → новый 200 → notice `password-changed`; reset с невалидным токеном → 400; forgot для несуществующего email → 200 (анти-enumeration), письма нет.
- `login-rate-limit.spec.ts` (2) — 5 invalid login (один IP) → 6-я 429 + `retry-after` header; correct creds после ban → тоже 429.
- `email-change.spec.ts` (3) — change → confirm → User.email обновлён, emailVerifiedAt set, старые refresh 401, notice на старый email, login c новым email + старый пароль 200; change с неверным паролем → 401; confirm чужим токеном → 401 token_mismatch.
- `verification-smoke.spec.ts` (3) — phone/start (GreenApi mock получает вызов с правильным форматом, код извлекается из текста) → guard rejects → confirm → guard accepts; неверный код → 400 + `attemptsLeft -= 1`; `greenApiSpy.failNext=true` → channel=EMAIL, OTP письмом.

**Тех-долг (фаза 2)**

- TODO: заменить голый `DATABASE_URL`/`REDIS_URL` на testcontainers (`@testcontainers/postgresql` + `@testcontainers/redis`) — чтобы CI не зависел от внешнего docker-compose.
- `singleFork: true` — тесты не параллельны (общий Postgres+Redis). Параллелизация потребует отдельных схем/префиксов.

### A6 — Web pages + shared form components + e2e

**Pages (`apps/web/src/app/`)**

- Группа `(auth)/` с layout'ом — узкий центрированный card (max-w-md). Страницы: `login`, `register`, `forgot`, `reset` (token из query), `verify-email` (RSC, POST на API без client JS), `verify-phone`.
- `me/page.tsx` (заменяет stub) — клиентская проверка `/me` через `useEffect`, на 401 → `/login`. Логаут.
- `me/settings/page.tsx` — 4 секции: profile (`UpdateMeRequest`), password (3 поля + `.refine` mismatch), email (2-step с check-inbox), avatar (file → presign PUT → confirm).

**Shared UI (`packages/ui/src/components/`) — все с Storybook**

- `PasswordInput` — Input с eye-toggle (lucide), `aria-pressed`, `tabIndex={-1}` на кнопке.
- `OtpInput` — 6 cells, paste-distribute, keyboard nav (Backspace/Arrow), `inputMode=numeric`, `autoComplete=one-time-code`, `forwardRef<OtpInputHandle>` с `focus()`/`clear()`.
- `CaptchaWidget` — динамическая загрузка `smartcaptcha.yandexcloud.net/captcha.js`, `window.smartCaptcha.render()`. Если `siteKey` пустой — dev-skip Button с токеном `'dev-token'` (синхронизировано с `YANDEX_CAPTCHA_SECRET=''` в API).

**Forms (`apps/web/src/components/auth/`)**

- React Hook Form + `@hookform/resolvers/zod`, схемы из `@avto05/validators` (Login/Register/PasswordForgot/PasswordReset/PhoneStart/ChangeEmail/UpdateMe/PasswordChange).
- `VerifyPhoneFlow` — 2 step через `useState` (не routes), `ResendButton` с countdown 60s, email-fallback кнопка.

**Infra**

- `apps/web/src/lib/api/client.ts` — `apiFetch<T>` обёртка, `credentials: 'include'`, `x-client: web`, throws `ApiError` с RFC 7807 `problem`.
- `apps/web/src/lib/api/auth.ts` — `authApi`, `meApi`, `verificationApi` объекты, типы из `@avto05/types`. Avatar upload-url передаёт `content-type-target` / `content-length-target` headers.
- `apps/web/src/lib/error-i18n.ts` — `mapApiErrorToI18n` → ключи под `auth.common`.
- `apps/web/messages/ru.json` — расширен блок `auth.{common,login,register,forgot,reset,verifyEmail,verifyPhone}` + `me.*` + `settings.{profile,password,email,avatar}`.
- `NEXT_PUBLIC_YANDEX_CAPTCHA_SITE_KEY` добавлен в `.env.example`.

**Tests**

- vitest 2.1 + jsdom + `@testing-library/react` 16: `LoginForm.test.tsx` (3 теста — captcha-gate, happy path, bad_credentials).
- Playwright 1.49: `apps/web/e2e/auth.spec.ts` — register→verify-email→login, forgot→reset, phone-verify через MailHog/whatsapp-mock. CI-интеграцию делает оркестратор.

### A8 — VerificationModule + Green API + email-fallback

**Добавлено в API (`apps/api/src/modules/verification/`)**

- `verification.module.ts` — собирает `VerificationService`, `GreenApiService`, `RequireVerifiedPhoneGuard`. Экспортирует `VerificationService` и guard через `index.ts` для cross-track использования.
- `verification.controller.ts` — все endpoint'ы под `JwtAuthGuard`:
  - `POST /verification/phone/start { phone, listingId? }` → `PhoneStartResponse { requestId, channel, maskedTarget, resendAvailableInSec, fallbackAvailable }`. Cooldown 60s по phoneHash, лимиты `phone-verify` (5/час phoneHash, 20/час IP) + `phone-verify-day` (10/день phoneHash, 100/день IP).
  - `POST /verification/phone/confirm { requestId, code }` → `PhoneConfirmResponse { verifiedPhoneId, phone }`. Constant-time HMAC-сравнение, `attemptsLeft -= 1` на промах, после 5 — 429 `otp_attempts_exhausted`.
  - `POST /verification/phone/resend { requestId, useEmailFallback? }` → `PhoneResendResponse { requestId, channel, resendAvailableInSec }`. Создаёт новый `OtpAttempt`, переиспользует `linkedListingId`.
- `verification.service.ts` — бизнес-логика. Хранение OTP в `OtpAttempt` (источник правды) + `requestId = otp.id`. `codeHash = HMAC-SHA256(PHONE_OTP_PEPPER, phone|userId|code)` — пеппер защищает от offline brute-force, привязка `userId+phone` исключает смешивание OTP двух устройств. `phoneHash = sha256(phone).slice(0,32)` для Redis-ключей; сам phone в plaintext в Redis не пишется.
- `green-api.service.ts` — адаптер: primary instance, retryable-фолбэк на backup при 429/5xx/timeout/network. `fetch` с `AbortController` (timeout `GREEN_API_TIMEOUT_MS=5000`). Без backup и retryable-ошибке — кидает caller'у; service-уровень включает email-fallback.
- `templates/whatsapp-otp.ts` — текст: `«Avto05.ru: ваш код подтверждения {code}. Никому не сообщайте. Действителен 5 минут.»`. Тексты в коде, не в админке Green API — намеренно (dev/prod consistency).

**Cross-track integration (даёт оркестратору фазы 1)**

- `apps/api/src/common/auth/require-verified-phone.guard.ts` — `RequireVerifiedPhoneGuard`. Берёт `request.user.id`, спрашивает `VerificationService.hasVerifiedPhone(userId)`, на отказ кидает `403 phone_not_verified` (Problem+JSON, type `urn:avto05:phone-not-verified`).
- Экспорт через `apps/api/src/modules/verification/index.ts`.
- **Что добавит оркестратор при мердже фазы 1**: `@UseGuards(JwtAuthGuard, RequireVerifiedPhoneGuard)` на `POST /listings/:id/submit` и на `PATCH /listings/:id` при изменении телефона. Это одна строка, не контракт-чейндж.

**Email-fallback при отказе WhatsApp**

- `mailer.service.ts` + `templates/index.ts`: новый шаблон `verification-otp` (письмо с 6-значным кодом, тот же TTL).
- `verification.service.deliver()`: при `useEmailFallback=true` или при ошибке `GreenApiService.send()` — если `User.emailVerifiedAt` → отправка через `MailerService.sendVerificationOtp`, channel в ответе = `EMAIL`. Если email не подтверждён → `503 verification_unavailable`.

**Расширено**

- `apps/api/src/config/env.ts` — `GREEN_API_TIMEOUT_MS` (default 5000), `PHONE_OTP_PEPPER` (min 8 chars; в production запрещён дефолт), `PHONE_OTP_TTL_SECONDS` (300), `PHONE_OTP_MAX_ATTEMPTS` (5), `PHONE_OTP_RESEND_COOLDOWN_SECONDS` (60).
- `apps/api/src/modules/auth/auth-rate-limiter.service.ts` — scope `phone-verify` и `phone-verify-day`.
- `apps/api/src/common/exceptions/http-problem.ts` — фабрика `ServiceUnavailable` (для 503 `verification_unavailable`).
- `apps/api/src/modules/mailer/mailer.service.ts` — `sendVerificationOtp({ to, name, code, idempotencyKey })`.

**Прочее**

- WhatsApp dev-mock: используем существующий `infra/whatsapp-mock` (без изменений). Адаптер шлёт `POST /waInstance{id}/sendMessage/{token}` — формат совпадает с моком.

**Тесты (vitest, 14 кейсов)**

- `test/verification/utils.spec.ts` — 5 кейсов: `normalizePhone` (+ префикс, trim, невалид), `maskPhone`.
- `test/verification/green-api.spec.ts` — 6 кейсов: успех primary; 5xx primary → backup; timeout primary → backup; 4xx (non-retryable) — без попытки backup; нет backup → throw; оба упали → throw.
- `test/verification/guard.spec.ts` — 3 кейса: пропуск verified, 403 unverified, 403 unauthorized.

Итого по треку A после A8: **82 теста**, `pnpm typecheck`/`lint --max-warnings=0` — зелёные.

---

### A5 — /me, аватар, смена email

**Контракты (аддитивно — `[contract-change]` низкорисковый)**

- `packages/validators/src/users.ts`: добавлены `ConfirmEmailChangeRequest { token }`, `ConfirmAvatarRequest { fileKey }`, `ConfirmAvatarResponse { avatarUrl }`.
- `packages/validators/src/openapi.ts`: пути `POST /me/email/confirm`, `POST /me/avatar/confirm`.
- `packages/types/src/index.ts`: `ConfirmEmailChangeDto`, `ConfirmAvatarDto`, `ConfirmAvatarResultDto`.
- `packages/types/src/queues.ts`: добавлено имя очереди `QUEUES.avatarCleanup = 'avatar.cleanup'` + payload `AvatarCleanupJobData { fileKey }`.

**Добавлено в API (`apps/api/src/modules/users/`)**

- `users.module.ts` — собирает контроллер и сервисы; зависит от `AuthModule`, `MailerModule`, `PrismaModule`.
- `users.controller.ts` — все endpoint'ы под `JwtAuthGuard`:
  - `GET /me` — `PrivateUserDto` с раскрытым `avatarUrl` через `resolveAvatarUrl`.
  - `PATCH /me` — `UpdateMeRequest` (name/region/city). `avatarUrl` в теле → `400 avatar_direct_update_forbidden`.
  - `POST /me/email/change` — шаг 1: проверка пароля → токен в Redis (TTL 1ч) → письмо подтверждения на новый email. Лимиты `email-change` (5/час IP, 5/день email). Анти-enumeration: при занятости отвечаем 200 без письма.
  - `POST /me/email/confirm` — шаг 2: токен → `User.email = newEmail`, `emailVerifiedAt = now`, revoke всех refresh-токенов, уведомление на старый email.
  - `POST /me/avatar/upload-url` — pre-signed PUT на S3 (TTL 5 мин). Лимит `avatar-upload-url` (30/час IP, 10/час user). Allowlist Content-Type: `image/jpeg|png|webp`.
  - `POST /me/avatar/confirm` — HEAD по `fileKey`, валидация CT/размера, swap `avatarUrl`, enqueue `avatarCleanup` для прежнего ключа.
- `users.service.ts` — `getMe` / `updateMe` (тримминг, `avatarUrl` игнорируется на уровне service).
- `users.dto.ts` — `resolveAvatarUrl` (legacy URL пропускает; ключ S3 → `publicUrl`); `publicUrlFromKey` (`S3_PUBLIC_BASE_URL` или `S3_ENDPOINT/S3_BUCKET`).
- `email-change.service.ts` — токен 32 байта base64url, в Redis под `auth:email-change:<sha256(token)>`. Атомарное удаление при confirm. Проверка `pending.userId === currentUser.id` (анти-CSRF).
- `avatar/avatar.service.ts` — формат ключа `users/{userId}/avatar/{ulid}.{ext}` (иммутабельные URL → CDN-friendly, atomic switch). Inline-процессор `avatarCleanup` под `WORKER_INLINE=1`.
- `avatar/avatar.s3.service.ts` — тонкий wrapper над `@aws-sdk/client-s3` + `s3-request-presigner`. Дублирование C's `S3Service` намеренное на время параллельных треков; при финальном мердже фазы 1 — единый сервис.

**Расширено**

- `apps/api/src/modules/mailer/templates/index.ts` — шаблоны `email-change-confirm` и `email-change-notice`.
- `apps/api/src/modules/mailer/mailer.service.ts` — `sendEmailChangeConfirm`, `sendEmailChangeNotice` с обязательным `idempotencyKey`.
- `apps/api/src/modules/auth/auth-rate-limiter.service.ts` — scope `avatar-upload-url` (30/час IP, 10/час user) и `email-change` (5/час IP, 5/день email).
- `apps/api/src/modules/auth/auth.module.ts` — экспортированы `PasswordService`, `TokenHasher`, `RefreshTokenService`, `AuthRateLimiterService`.
- `apps/api/src/config/env.ts` — `AVATAR_MAX_BYTES` (default 2MB), `AVATAR_PRESIGN_TTL_SECONDS` (default 300), `AVATAR_PRESIGN_PER_HOUR` (default 10).
- `apps/api/src/common/queue/queue.module.ts` — регистрация очереди `QUEUES.avatarCleanup`.

**Прочее**

- Имена очередей переключены на `QUEUES` из `@avto05/types` (источник правды для api ↔ apps/worker). `WORKER_INLINE` остаётся для CI/e2e и dev до полной миграции на `apps/worker`.

**TODO (фаза 2)**

- Server-side resize аватара 256×256 + 512×512 — требует процессор `avatar.process` в `apps/worker` (zone трека C). Сейчас фронт показывает оригинал через CSS.

**Тесты (vitest)**

- `test/users/dto.spec.ts` — 6 кейсов (`publicUrlFromKey` derive/CDN/слэши; `resolveAvatarUrl` null/legacy/key).
- `test/users/avatar.spec.ts` — 6 кейсов (отказ по CT, отказ по размеру, формат ULID-ключа, чужой fileKey, отсутствующий файл в S3, успешный confirm).

Итого по треку A: **60 тестов** (`pnpm --filter @avto05/api test`), `pnpm typecheck`/`lint --max-warnings=0` — зелёные.

---

### A1 + A2 — Auth core, refresh rotation, reuse-detection

**Добавлено**

- `apps/api/src/config/env.ts` — Zod-валидация переменных окружения; на старте API падает с детальным сообщением об отсутствующих/невалидных значениях.
- `apps/api/src/common/auth/jwt-auth.guard.ts` + `public.decorator.ts` — глобальный default-deny через `APP_GUARD`; `@Public()` снимает защиту с публичных endpoint'ов (auth/register, login, refresh, email/verify, password/forgot|reset, /v1/health, /v1/ready).
- `apps/api/src/common/queue/queue.module.ts` — `QueueRegistry` с очередями `mail`, `mx-check`, `whatsapp-otp`. При `WORKER_INLINE=1` (по умолчанию в dev) регистрирует BullMQ processor'ы внутри API. После выкатки `apps/worker` (трек C4) — `WORKER_INLINE=0`.
- `apps/api/src/common/redis/redis.module.ts` — глобальный `ioredis` клиент с graceful shutdown.
- `apps/api/src/common/exceptions/http-problem.ts` — фабрики Problem+JSON (`BadRequest`, `Unauthorized`, `Forbidden`, `NotFound`, `Conflict`, `TooManyRequests`, `Validation`); `AllExceptionsFilter` пробрасывает payload как есть, если он уже в формате Problem.
- `apps/api/src/modules/auth/`:
  - `password.service.ts` — Argon2id (m=19456, t=2, p=1, OWASP 2024).
  - `token-hasher.service.ts` — генерация (32 байта, base64url) и SHA-256 хеш одноразовых токенов; constant-time сравнение.
  - `refresh-token.service.ts` — issue/rotate/revoke. JWT (HS256, `JWT_REFRESH_SECRET`), `jti = RefreshToken.id` (cuid2). Хеш сырого JWT хранится в `RefreshToken.tokenHash`. На rotate: проверка subject, подписи, expiry, hash; на revoked → reuse-detection (помечается в Redis `auth:rt:reused:<jti>` на 7 дней + `revokedAt` для всей цепочки сессий пользователя). Транзакционная ротация в `prisma.$transaction`.
  - `captcha.service.ts` — Yandex SmartCaptcha validate с 10-секундным token-кешем в Redis. В dev при пустом `YANDEX_CAPTCHA_SECRET` пропускает с warning'ом; в prod env-валидация падает на старте.
  - `mx-check.service.ts` — MX-resolve по email через job в очереди `mx-check`. Fire-and-forget из `register`. Не блокирует регистрацию (POST /auth/register отвечает быстро).
  - `auth.service.ts` — register / login / refreshSession / logout / verifyEmail / resendEmailVerification / forgotPassword / resetPassword / changePassword / getMe.
    - Email нормализуется (lowercase + trim), уникальность через `prisma.user.unique`.
    - Constant-time login: на missing user выполняется фейковый Argon2 verify, чтобы не светить факт существования адреса.
    - На reset-пароля и change-пароля инвалидируются все активные refresh-токены пользователя.
    - Email/reset/verify-токены хранятся в `OtpAttempt` (`purpose=EMAIL_VERIFICATION|PASSWORD_RESET`, `channel=EMAIL`, `codeHash=sha256(token)`).
  - `auth.controller.ts` — REST. Единый `/auth/refresh` принимает токен из cookie `avto05_rt` ИЛИ из body (mobile). На login/register/refresh для web-клиентов ставится HttpOnly+Secure(prod)+SameSite=Lax cookie. На logout cookie очищается. Detection web: `X-Client` header → `Sec-Fetch-Site` → `Origin` whitelist (localhost / *.avto05.ru/local).
  - `cookie.ts` — единая константа `REFRESH_COOKIE_NAME = 'avto05_rt'`, `path=/`, `maxAge = JWT_REFRESH_TTL` в секундах.
  - `auth.dto.ts` — мапперы Prisma User → Zod `UserPrivate`/`LoginResponse`/`AuthMeResponse`.
- `apps/api/src/modules/mailer/`:
  - `mailer.service.ts` + adapter-интерфейс (`MailerAdapter`).
  - `smtp.adapter.ts` — `nodemailer`, активен по умолчанию (MailHog в dev).
  - `unisender-go.adapter.ts` — REST `email/send.json`. Переключение по `UNISENDER_GO_API_KEY` (через DI factory, один раз на старте).
  - `templates/` — три шаблона (`renderEmailVerification`, `renderPasswordReset`, `renderPasswordChanged`); тонкий рендерер с HTML-escape без зависимостей.
  - В `MailerModule` зарегистрирован inline-processor очереди `mail`. На отказе adapter'а — BullMQ exponential backoff, до 5 попыток.
- `apps/api/test/` — vitest unit-тесты: `PasswordService`, `TokenHasher`, `cookie/refreshCookieOptions`, `isWebClient`, `mailer/templates` (HTML-escape, подстановки).
- `apps/api/vitest.config.ts` — конфиг vitest.
- `apps/api/README.md` — раздел ENV, эндпоинты, поведение cookie, очереди, что не реализовано в текущем PR.

**Изменено**

- `apps/api/src/app.module.ts` — подключены `ConfigModule`, `RedisModule`, `QueueModule`, `MailerModule`. Глобальный `APP_GUARD = JwtAuthGuard`.
- `apps/api/src/main.ts` — env через `loadEnv()`, регистрация `@fastify/cookie`.
- `apps/api/src/modules/auth/jwt.strategy.ts` — секрет берётся из валидированного env, payload типизирован, `validate` возвращает `AuthenticatedUser` с `emailVerifiedAt`.
- `apps/api/src/common/decorators/current-user.decorator.ts` — `role: UserRole`, `emailVerifiedAt: string | null`.
- `apps/api/src/modules/health/health.controller.ts` — `@Public()` на `/health`, `/ready` (default-deny не должен их закрывать).
- `apps/api/src/common/filters/all-exceptions.filter.ts` — поддержка Problem+JSON payload-объектов из `http-problem.ts`.
- `apps/api/package.json` — добавлены `argon2`, `bullmq`, `nodemailer`, `@fastify/cookie`, `@types/nodemailer`, `vitest`.

**Зависимости (новые)**

- `argon2@^0.41.1` — Argon2id (нативный). Параметры зашиты в `password.service.ts`.
- `bullmq@^5.34.0` — очереди.
- `nodemailer@^6.10.0` — SMTP в dev.
- `@fastify/cookie@^11.0.1` — cookie I/O.
- `vitest@^2.1.8` — unit-тесты.

**Контракты**

- Без `[contract-change]`: использованы существующие Zod-схемы из `@avto05/validators`. `RefreshResponse` отдаёт `accessToken/refreshToken/expiresIn` (как и было); web-клиент игнорирует `refreshToken` в теле и читает cookie.

**Известные блокеры (не моя зона)**

- `apps/api/src/modules/catalog/**` (трек B) и `apps/api/src/modules/listings/history.service.ts` (трек C) ломают глобальный `pnpm typecheck` (`BrandDto refers to a value, but is being used as a type`, `Prisma cannot be used as a value`). Мои файлы проходят typecheck чисто. Эскалировано — нужны фиксы в треках B/C, иначе CI на этом PR не зелёный из-за чужого кода.

**Не сделано (последующие PR-ы трека A)**

- A3 — Yandex SmartCaptcha guard как декоратор `@Captcha('register')` + интеграция в throttler-ключ.
- A4 — выделение mailer в отдельный workspace package, mjml/handlebars при росте числа шаблонов, ретраи UniSender Go.
- A5 — `/me` PATCH, `/me/email/change`, `/me/avatar/upload-url` (S3 pre-signed).
- A6 — web-страницы Login/Register/Forgot/Reset/Verify/Profile/Settings.
- A7 — `@nestjs/throttler` + Redis storage; ключи: IP и email (раздельно).
- A8 — `VerificationModule` + Green API адаптер.

---

## Phase 3 #4b cleanup (2026-05-01)

Зачищены 5 integration-спеков, упавших после снятия `EmailEvent` блокера в Phase 2.5 #4. Корни были разные, но накапливались под маской сломанного `resetDb()`.

**Фиксы по спекам**

- `email-change.spec.ts` (3 subtests): `ZodValidationPipe` в `@UsePipes` применялся ко всем параметрам контроллера (`@Body`, `@CurrentUser`, `@Req`); на `@CurrentUser` schema ожидала body и валила 422. Фикс: pipe пропускает всё кроме `metadata.type === 'body'`. Изменение в `apps/api/src/common/pipes/zod-validation.pipe.ts`.

- `verification-smoke.spec.ts` (3 subtests): тот же root cause — `@CurrentUser` в `verification.controller.ts` ловил schema-валидацию. Закрыт фиксом в pipe.

- `password-reset.spec.ts` (1 subtest c полным flow): race между `POST /auth/password/forgot` (возвращает 200 сразу) и BullMQ inline-worker'ом, который шлёт письмо. Фикс: `TestMailbox.waitForMail()` с polling 6s, `mailbox.latestTo` заменён на `waitForMail` в спеках. Параллельно — root cause доставки писем (см. ниже).

- `login-rate-limit.spec.ts` (subtest 1): `registerAndVerify` в helper'е делал успешный login, что инкрементировало rate-limit счётчик; в for-цикле теста 5 неудач → 6-я попытка превышала лимит. Фикс: `AuthRateLimiterService.reset()` + вызов в `auth.service.ts` на успешный login. Стандартное поведение: успешная identity = сброс брут-форс счётчика. Контракт response не меняется.

- `register-full-cycle.spec.ts` (subtest 1): race на доставку email в TestMailbox после `POST /auth/register`. Закрыт `waitForMail`.

**Drive-by фиксы (root causes для всей доставки писем в integration-тестах)**

- `apps/api/src/common/queue/queue.module.ts`: BullMQ Worker'ы пользовались shared Redis singleton'ом, что после первого blocking BLPOP ломало pub/sub subscription на `bull:*:events` (Worker подбирал первый job, потом висел). Каждому Worker'у выдан отдельный `ioredis` connection из `REDIS_URL` (не `redis.duplicate()` — оно нестабильно с pub/sub в bullmq 5.x). На connection повешен silent `error` listener против "Connection is closed" rejection при teardown.

- `apps/api/src/modules/mailer/mailer.service.ts`: `jobId = mail:${template}:${hash12(...)}` содержал `:` — это не падает в bullmq 5.x на add (валидация снята), но это нарушение правила Phase 2.5 #3 (см. `AGENT_GUIDE §17b.5`); зачищен на дефисы для согласованности с остальной шиной.

- `apps/api/test/integration/lib/test-app.ts`: `resetRedis()` делал `FLUSHDB`, что валило state BullMQ Worker'ов между тестами; заменён на scan + del всего кроме `bull:*`. Также добавлен `await app.get(QueueRegistry).waitForWorkersReady()` после `app.init()` — иначе первый job после старта app терялся в wait-state до момента subscription Worker'а.

- `apps/api/test/integration/lib/setup-env.ts`: глушим конкретный `unhandledRejection` `Connection is closed.` от ioredis на teardown bullmq — pre-existing race между `Worker.close()` и pending BLPOP.

**Тестовые фикстуры**

- `apps/api/test/integration/lib/test-mailer.ts` — добавлен `TestMailbox.waitForMail(to, template, timeoutMs=6000)` с polling 25ms.
- `apps/api/test/integration/lib/helpers.ts` — `registerAndVerify` использует `waitForMail`.
- 4 unit-теста в `apps/api/test/notifications/mappers-and-listener.spec.ts` обновлены под зачищенные dedupeKey'и (`chat-msg-`, `review-new-`, `billing-success-`, `billing-failed-`) — pre-existing рассинхрон с кодом Phase 2.5 #3.

**Гейты**

- `pnpm --filter @avto05/api typecheck` ✅
- `pnpm --filter @avto05/api lint` ✅
- `pnpm --filter @avto05/api test` ✅ 161/161
- `pnpm --filter @avto05/api test:integration` ✅ 37/37 (9 spec files)

**Контракты**

- Без `[contract-change]`. Все изменения внутри auth-зоны: pipe behaviour стал корректнее (pipe для body не должен ломаться об не-body params), rate-limit reset на успешном login — стандартное поведение, response shape не изменился.
