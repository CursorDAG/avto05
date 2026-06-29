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

`CaptchaWidget` из `@avto05/ui`. При пустом `NEXT_PUBLIC_YANDEX_CAPTCHA_SITE_KEY` — dev-skip кнопка, синхронизировано с API (`YANDEX_CAPTCHA_SECRET=''`).

## Env

- `NEXT_PUBLIC_API_URL` — базовый URL API (с `/v1`).
- `NEXT_PUBLIC_YANDEX_CAPTCHA_SITE_KEY` — site key Яндекс SmartCaptcha. Пусто = dev-skip.

## Запуск

```bash
pnpm --filter @avto05/web dev          # http://localhost:3000
pnpm --filter @avto05/web test         # vitest
pnpm --filter @avto05/web test:e2e     # playwright (нужен запущенный api+mocks)
```
