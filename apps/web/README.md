# @avto05/web

Публичный сайт Avto05.ru. Next.js 15 (App Router) + React 19 + Tailwind preset из `@avto05/ui` + next-intl (RU).

## Запуск

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local
pnpm --filter @avto05/web dev
```

Сайт поднимется на `http://localhost:${WEB_PORT:-3000}`. API ожидается на `${NEXT_PUBLIC_API_URL}` (по умолчанию `http://localhost:4000/v1`). На время фазы 0 страницы — заглушки; реальная функциональность появится в треках B–F фазы 1.

## Структура

```
src/
  app/                 # App Router: layout, страницы, sitemap.ts, robots.ts
  components/layout/   # Header, Footer, SearchBar
  i18n/request.ts      # next-intl getRequestConfig
  lib/env.ts           # Zod-валидированный публичный env
  styles/globals.css   # импорт токенов из @avto05/ui + утилиты
messages/ru.json       # ключи переводов (RU базовый)
```

## Скрипты

- `pnpm dev` — Next dev-server
- `pnpm build` — продакшн-сборка
- `pnpm start` — продакшн-сервер (после build)
- `pnpm typecheck` — `tsc --noEmit`
- `pnpm lint` — eslint, max-warnings=0

## Переменные окружения

| Переменная                       | Назначение                              | Дефолт                          |
| -------------------------------- | --------------------------------------- | ------------------------------- |
| `WEB_PORT`                       | Порт Next dev-server                    | `3000`                          |
| `NEXT_PUBLIC_API_URL`            | Базовый URL REST API (`/v1`)            | `http://localhost:4000/v1`      |
| `NEXT_PUBLIC_WS_URL`             | URL WebSocket-шлюза (chat, фаза 2)      | `ws://localhost:4000`           |
| `NEXT_PUBLIC_SITE_URL`           | Канонический URL сайта (для metadata, sitemap, robots) | `http://localhost:3000` |
| `NEXT_PUBLIC_PLAUSIBLE_DOMAIN`   | Домен для Plausible (опционально)       | —                               |

Валидация через Zod в `src/lib/env.ts` — отсутствие или невалидное значение бросит ошибку на старте.

## Дизайн-система

UI-компоненты — из `@avto05/ui` (`Button`, `Input`, `Card`, `Badge`, `Logo`).
Tailwind подключается через preset `@avto05/ui/tailwind-preset`. Глобальные CSS-переменные shadcn — в `@avto05/ui/styles/globals.css`, импортируются в `src/styles/globals.css`. **Arbitrary values запрещены** — только токены (см. `docs/DESIGN_SYSTEM.md`).

## SEO

- `metadata` в `layout.tsx` — `metadataBase`, `title.template`, OG, robots.
- `app/sitemap.ts` и `app/robots.ts` — генерируются из `NEXT_PUBLIC_SITE_URL`.
- Schema.org `Vehicle` для карточек объявлений — задача F6 (фаза 1).

## i18n

`next-intl` в single-locale режиме (RU). Сообщения — `messages/ru.json`. Заложено место для аварского/даргинского — реализация только при бизнес-запросе.
