# auth/ — клиентские формы аутентификации

Изолированная зона трека A. Соседние треки сюда не пишут.

## Состав

- `LoginForm` — `LoginRequest` + captcha. Успех → `router.replace('/me')`.
- `RegisterForm` — `RegisterRequest` + captcha. Успех → экран «проверьте почту».
- `ForgotForm` — `PasswordForgotRequest` + captcha. Анти-энумерация: один экран на любой исход.
- `ResetForm({ token })` — `PasswordResetRequest` + `confirmPassword` (`.refine` mismatch). Token из query `/reset?token=...`.
- `VerifyPhoneFlow` — двухшаговый поток в одном компоненте через `useState` (не routes; reload → начинаем заново). Resend 60s cooldown, email-fallback опционально.

`/verify-email` живёт как **RSC** в `app/(auth)/verify-email/page.tsx` — POST на API сервер-сайд, без client JS.

## Контракты

Схемы Zod — из `@avto05/validators`. Типы DTO — из `@avto05/types`. API-вызовы — через `@/lib/api/auth`.

## Ошибки

Все исключения проходят через `mapApiErrorToI18n` (`@/lib/error-i18n`) → ключ под `auth.common.*`. Не выводим `error.message` напрямую — всегда i18n.

## Captcha

`CaptchaWidget` из `@avto05/ui` — пазл-слайдер, вся проверка на API:

1. `GET /auth/captcha`. API рисует картинку с вырезом и отдельный фрагмент. Правильная позиция хранится только в Redis.
2. Пользователь двигает ползунок. Позиция уходит в `POST /auth/captcha/verify`. На один челлендж даётся одна попытка.
3. При успехе API выдаёт одноразовый `captchaToken` на 5 минут. Форма передаёт его в register/login/forgot/resend.

Если позиция не совпала, виджет берёт новый челлендж. После 8 ошибок за 15 минут API отвечает `429 captcha_locked` с `retryAfter`, а виджет показывает обратный отсчёт.

После любой ошибки отправки форма сбрасывает виджет (`resetKey`), потому что API гасит токен при первой же проверке.

В тестах API подменяет fetch-мок из `vitest.setup.ts`. e2e перехватывает `/auth/captcha/verify` и отдаёт пропуск `dev`, который принимает только API в development/test.

## Env

- `NEXT_PUBLIC_API_URL` — базовый URL API (с `/v1`).
- CAPTCHA настраивается только на API через `AUTH_CAPTCHA_SECRET`; внешний браузерный виджет не используется.

## Запуск

```bash
pnpm --filter @avto05/web dev          # http://localhost:3000
pnpm --filter @avto05/web test         # vitest
pnpm --filter @avto05/web test:e2e     # playwright (нужен запущенный api+mocks)
```
