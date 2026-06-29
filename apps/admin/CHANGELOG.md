# Changelog · @avto05/admin

## 0.0.0 — 2026-04-29

- F0.8: Skeleton Next.js 15 (App Router) на порту 3001, отдельный домен `admin.avto05.ru`.
- Tailwind preset из `@avto05/ui`, ту же дизайн-систему.
- Sidebar layout (Дашборд, Модерация, Объявления, Пользователи, Жалобы, Аналитика, Настройки) + защищённый сегмент `(protected)/` с серверной проверкой сессии.
- Страница `/login` + клиентская `LoginForm`, прокси `/api/auth/login` на `${NEXT_PUBLIC_API_URL}/auth/login` (с обработкой `501` — заготовка под трек A).
- `/api/auth/logout` чистит сессионную cookie и редиректит на `/login`.
- Cookie-сессия (base64-JSON) — временная схема скелета; будет заменена на подписанную в треке A.
- Глобально `noindex,nofollow`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`.
- `pnpm typecheck` и `pnpm lint` зелёные.
