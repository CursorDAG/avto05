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

В фазе 0 эндпоинт возвращает `501 Not Implemented` — реальный логин подключится в треке A фазы 1. Сейчас попытка входа покажет сообщение об этом.

После успешного логина в HttpOnly-cookie `ADMIN_SESSION_COOKIE` пишется минимальная сессия (`userId`, `email`, `role`). Доступ разрешён только ролям `MODERATOR`, `ADMIN`, `SUPERADMIN`.

> ⚠️ Текущая реализация сессии — base64-JSON для скелета. В фазе 1 заменим на подписанные/шифрованные токены (`iron-session` или JWT cookie с проверкой подписи на каждом запросе).

## Структура

```
src/
  app/
    layout.tsx              # html/body + глобальные стили
    (protected)/            # защищённый сегмент (sidebar layout)
      layout.tsx            # readSession() → redirect /login если нет
      page.tsx              # дашборд (заглушка)
      moderation/
      listings/
      users/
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
| `ADMIN_SESSION_COOKIE`   | Имя cookie сессии                           | `avto05_admin_session`                       |
| `ADMIN_SESSION_SECRET`   | Секрет (≥32 байта). Будет использован для подписи в фазе 1. | `dev-admin-session-secret-change-me-32-bytes-min` |

## SEO/безопасность

- `X-Robots-Tag: noindex, nofollow` глобально.
- `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`.
- Метаданные `robots: noindex` в root layout.
