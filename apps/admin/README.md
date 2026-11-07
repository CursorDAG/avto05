# @avto05/admin

Админка/модераторка Avto05.ru. Next.js 15 (App Router) на отдельном домене (`admin.avto05.ru`), порт 3001 локально.

## Запуск

```bash
pnpm install
cp apps/admin/.env.example apps/admin/.env.local
pnpm --filter @avto05/admin dev
```

Открыть `http://localhost:${ADMIN_PORT:-3001}`. Без авторизации — редирект на `/login`.

## Авторизация

Логин делается POST на `/api/auth/login`, который проксирует запрос в NestJS API (`${NEXT_PUBLIC_API_URL}/auth/login`). API проверяет учётные данные, возвращает пользователя и токены.

После успешного логина в HttpOnly-cookie `ADMIN_SESSION_COOKIE` пишется сессия
(`userId`, `email`, `role`, access/refresh-токены для JWT-моста к API) в формате
`base64url(JSON).HMAC-SHA256` — подпись проверяется на каждом запросе
(`lib/session-codec.ts`, секрет `ADMIN_SESSION_SECRET`). Доступ разрешён только
ролям `MODERATOR`, `ADMIN`, `SUPERADMIN`.

## Безопасность (MFA)

- `/security` — включение/отключение TOTP-второго фактора: секрет для ручного
  ввода в аутентификатор (QR-код — отдельная задача с зависимостью), otpauth-ссылка,
  10 резервных кодов (показываются один раз), отключение по паролю + коду.
- **Смена роли** (`/users`, `PATCH /admin/users/:id/role`) доступна только
  `SUPERADMIN` и требует включённой MFA + поле «Код MFA» в строке пользователя.
  Код уходит в API заголовком `x-mfa-code`; ошибки показываются баннером со
  ссылкой на «Безопасность».
- BFF-роуты `/api/mfa/{status,setup,enable,disable}` держат сессию на сервере —
  браузер не видит токены API.

## Проверка объявлений (модератор)

- Дашборд `/` показывает очередь, счётчики за день и среднее время проверки; у роли `MODERATOR` заголовок — «Кабинет модератора».
- `/moderation` — очередь `SUBMITTED` (премодерация) и `NEEDS_HUMAN` (антифрод): фильтры, fraud-score, ссылка «открыть на сайте», одобрение/отклонение с причиной.
- Премодерация управляется ключом `moderation.listingsRequireApproval` (тумблер на `/moderation` и в `/config`, только ADMIN/SUPERADMIN).
- `/listings` — все объявления через `GET /admin/listings` (любой статус, поиск по
  заголовку/номеру/email, счётчики по статусам, пагинация).
- `/reviews` — модерация отзывов (`/mod/reviews`): очередь, одобрение, отклонение.
- Счётчик очереди виден в сайдбаре и в мобильной навигации.

## Риск объявления (fraud-score)

`Listing.fraudScore` — оценка 0..100, её считает worker `antifraud-scoring` при сабмите
(`apps/worker/src/processors/antifraud/scoring.ts`) как сумму весов сработавших сигналов:

| Сигнал                    | Вес |
| ------------------------- | --- |
| `NEW_USER_UNDER_24H`      | 15  |
| `DUPLICATE_PHOTO`         | 35  |
| `DUPLICATE_TEXT`          | 25  |
| `BLACKLIST_HIT`           | 50  |
| `MULTI_ACCOUNT_FP`        | 30  |
| `CONTACT_SHARED_HISTORY`  | 10  |

Расшифровка лежит в `ListingScore.signals` и приходит в очередь как `scoreSignals`.
Если score выше `fraud.scoreThreshold` (AdminConfig, по умолчанию 60), объявление
переводится в `NEEDS_HUMAN` и создаётся `FraudReport(HIGH_SCORE)` — он виден в
разделе «Жалобы антифрода». Очередь отсортирована по убыванию риска.

## Структура

```
src/
  app/
    layout.tsx              # html/body + глобальные стили
    (protected)/            # защищённый сегмент (sidebar layout)
      layout.tsx            # readSession() → redirect /login если нет
      page.tsx              # дашборд: очередь, счётчики, CTA
      moderation/           # очередь проверки + одобрение/отклонение
      listings/             # поиск по опубликованным объявлениям
      users/                # поиск, бан/разбан, смена роли (SUPERADMIN + MFA)
      security/             # MFA: включение/отключение, резервные коды
    login/                  # публичная страница входа
    api/auth/{login,logout}/route.ts
    not-found.tsx
  components/layout/Sidebar.tsx
  lib/{env.ts,session.ts}
  styles/globals.css
```

## Скрипты

- `pnpm dev`, `pnpm build`, `pnpm start`
- `pnpm typecheck` — `tsc --noEmit`
- `pnpm lint` — eslint, max-warnings=0

## Переменные окружения

| Переменная               | Назначение                                  | Дефолт                                       |
| ------------------------ | ------------------------------------------- | -------------------------------------------- |
| `ADMIN_PORT`             | Порт Next dev-server                        | `3001`                                       |
| `NEXT_PUBLIC_API_URL`    | Базовый URL REST API                        | `http://localhost:4000/v1`                   |
| `NEXT_PUBLIC_SITE_URL`   | Публичный сайт (ссылки «открыть на сайте»)  | `http://localhost:3100`                      |
| `ADMIN_SESSION_COOKIE`   | Имя cookie сессии                           | `avto05_admin_session`                       |
| `ADMIN_SESSION_SECRET`   | Секрет (≥32 байта). Будет использован для подписи в фазе 1. | `dev-admin-session-secret-change-me-32-bytes-min` |

## SEO/безопасность

- `X-Robots-Tag: noindex, nofollow` глобально.
- `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`.
- Метаданные `robots: noindex` в root layout.
