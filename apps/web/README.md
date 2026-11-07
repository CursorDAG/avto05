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
  app/                 # App Router: layout, страницы, sitemap.xml/, sitemap/[id]/, robots.ts
  lib/sitemap-data.ts  # данные и рендер sitemap-index (страницы, бренды, объявления)
  components/layout/   # Header, Footer, SearchBar
  i18n/request.ts      # next-intl getRequestConfig
  lib/env.ts           # Zod-валидированный публичный env
  styles/globals.css   # импорт токенов из @avto05/ui + утилиты
messages/ru.json       # ключи переводов (RU базовый)
```

## Скрипты

- `pnpm dev` — Next dev-server
- `pnpm build` — продакшн-сборка. Standalone по умолчанию включается только на
  не-Windows (Docker/CI): на Windows он падает на symlink-ах (EPERM без Developer
  Mode), поэтому там собирается обычный билд. Принудительно: `NEXT_STANDALONE=1`
  (включить) или `=0` (выключить). Собирать при запущенном `dev` нельзя — Windows
  держит файлы `.next`.
- `pnpm start` — продакшн-сервер (после build)
- `pnpm typecheck` — `tsc --noEmit`
- `pnpm lint` — eslint, max-warnings=0
- `pnpm test` — vitest (компоненты)
- `pnpm test:e2e` — Playwright против живого стека

## E2E (Playwright)

Тесты в `e2e/`, конфиг `playwright.config.ts`. Требуют поднятых web (3100), admin (3001), api (4000)
и Docker-инфраструктуры. Браузер — системный Chrome (`channel: 'chrome'`), `playwright install` не нужен.

```bash
pnpm --filter @avto05/web test:e2e
pnpm --filter @avto05/web exec playwright test e2e/moderation-publish.spec.ts
```

- `moderation-publish.spec.ts` — черновик → загрузка фото в MinIO → submit → одобрение в админке → страница доступна гостю.
- `reports.spec.ts` — жалоба с карточки объявления → очередь в админке → отклонение жалобы.
- `auth.spec.ts` — регистрация → подтверждение email → вход; сброс пароля; подтверждение
  телефона (WhatsApp-мок недоступен для чтения, поэтому OTP берётся из email-fallback через MailHog;
  между отправками 60с cooldown — тест идёт ~1 минуту).
- `compare.spec.ts` — список сравнения (localStorage) и кнопка «В сравнение» на карточке.
- `dismantlers.spec.ts` — `/dismantlers` и бейдж типа дилера на профиле. Требует
  демо-разборку из seed: `pnpm --filter @avto05/db seed:dev` (иначе тесты скипаются).
- `offline.spec.ts` — precache app shell и страница `/offline`.
- `parts.spec.ts` — витрина запчастей и переключатель «Авто | Запчасти».

Тесты создают и удаляют свои данные; жалобы помечаются префиксом `e2e-report` в комментарии.

## Переменные окружения

| Переменная                       | Назначение                              | Дефолт                          |
| -------------------------------- | --------------------------------------- | ------------------------------- |
| `WEB_PORT`                       | Порт Next dev-server                    | `3000`                          |
| `NEXT_PUBLIC_API_URL`            | Базовый URL REST API (`/v1`)            | `http://localhost:4000/v1`      |
| `NEXT_PUBLIC_WS_URL`             | URL WebSocket-шлюза (chat, фаза 2)      | `ws://localhost:4000`           |
| `NEXT_PUBLIC_SITE_URL`           | Канонический URL сайта (для metadata, sitemap, robots) | `http://localhost:3000` |
| `NEXT_PUBLIC_ADMIN_URL`          | URL админки (ссылки модератора из `/me`) | `http://localhost:3001`       |
| `NEXT_PUBLIC_PLAUSIBLE_DOMAIN`   | Домен для Plausible (опционально)       | —                               |

Валидация через Zod в `src/lib/env.ts` — отсутствие или невалидное значение бросит ошибку на старте.

## Кабинет модератора

`/me` учитывает роль: для `MODERATOR`/`ADMIN`/`SUPERADMIN` сверху показывается блок
«Кабинет модератора» со счётчиком `/admin/moderation/stats` и кнопками перехода в админку
(`NEXT_PUBLIC_ADMIN_URL`). В шапке — меню пользователя со ссылкой «Модерация».
Состояние меняется по событию `avto05:auth-changed` (см. `lib/api/auth.ts`).

## Дизайн-система и палитра

Светлая тема на грани белого: фон `#FAFDFF` с минимальным градиентом
(белый → `#F6FBFF`), прохладные нейтрали и тени, градиентное «небо» на
главной. Акцент — глубокий синий из логотипа (`#0E6E9F`), вторичный — горный
зелёный; красный остался в логотипе и в `danger`-семантике. Токены живут в
CSS-переменных `--brand-*`, `--neutral-*`, `--brand-gradient`, `--hero-sky`
(см. `docs/DESIGN_SYSTEM.md` → «Тёплая тема» и «Переключение палитры»).

- `/?brand=classic` — прежняя красная палитра (выбор запоминается в localStorage),
  `/?brand=logo` — вернуться к новой.
- Классы `brand-red-*` — алиас `brand-accent-*` (рендерятся синим); новый код — через
  `brand-accent-*`.

## Дизайн-система

UI-компоненты — из `@avto05/ui` (`Button`, `Input`, `Card`, `Badge`, `Logo`).
Tailwind подключается через preset `@avto05/ui/tailwind-preset`. Глобальные CSS-переменные shadcn — в `@avto05/ui/styles/globals.css`, импортируются в `src/styles/globals.css`. **Arbitrary values запрещены** — только токены (см. `docs/DESIGN_SYSTEM.md`).

## SEO

- `metadata` в `layout.tsx` — `metadataBase`, `title.template`, OG, robots.
- Sitemap-index: `/sitemap.xml` (`app/sitemap.xml/route.ts`) перечисляет шарды,
  `/sitemap/0.xml` — статические страницы и бренды, `/sitemap/N.xml` — объявления
  по 1000 URL (`app/sitemap/[id]/route.ts`, данные — `lib/sitemap-data.ts`).
  Шардов столько, сколько нужно (нарезка по курсорам пагинации), лимит Google
  в 50 000 URL на файл при таком размере шарда не достигается.
- `app/robots.ts` — генерируется из `NEXT_PUBLIC_SITE_URL`, ссылается на `/sitemap.xml`.
- Schema.org `Vehicle` для карточек объявлений — задача F6 (фаза 1).

## Картинки

`next/image` работает с оптимизатором: `sharp` — прод-зависимость `@avto05/web`
(Next берёт его автоматически). Dev-MinIO разрешён в `images.remotePatterns`
(`localhost` и `127.0.0.1`); seed-превью — локальные WebP. Карточки отдают AVIF/WebP
через `/_next/image` — LCP-картинки с `priority`, остальные ленивые.

## i18n

`next-intl` в single-locale режиме (RU). Сообщения — `messages/ru.json`. Заложено место для аварского/даргинского — реализация только при бизнес-запросе.
