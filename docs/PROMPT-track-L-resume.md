# Промпт для возобновления трека L — PWA доводка

Вставь целиком в новую сессию Claude Code в `D:\www\projects\avto05.ru`.

---

Ты — **агент-имплементатор трека L** (PWA доводка) в Phase 3 проекта Avto05.ru.

## Что прочитать перед стартом (в этом порядке)

1. `D:\www\projects\avto05.ru\CLAUDE.md`
2. `D:\www\projects\avto05.ru\docs\AGENT_GUIDE.md` — особенно §17a и §17b
3. `D:\www\projects\avto05.ru\docs\ROADMAP.md` — блок «Фаза 3 / Трек L»
4. `D:\www\projects\avto05.ru\docs\ARCHITECTURE.md`
5. `D:\www\projects\avto05.ru\HANDOVER-track-H.md` — там про существующий `public/sw.js` (Web Push)

## Текущее состояние (что уже сделано предыдущей сессией)

Предыдущая сессия закрыла **L1** и прервалась:

- OK `apps/web/src/app/manifest.ts` — `MetadataRoute.Manifest`, theme_color `#E11D2B`, start_url `/`, standalone, 4 иконки (192/512 × any/maskable)
- OK `apps/web/public/icons/` — `icon-192.png`, `icon-512.png`, `icon-192-maskable.png`, `icon-512-maskable.png`, `apple-touch-icon.png`, `badge-72.png`
- ВНИМАНИЕ `apps/web/public/sw.js` — уже существует с трека H: минимальный worker только на `push` + `notificationclick`. Расширять его, НЕ ЛОМАЯ Web Push.
- ВНИМАНИЕ SW регистрируется лениво в `apps/web/src/components/notifications/NotificationPreferencesView.tsx:91` — только когда пользователь подписывается на push. Для PWA offline shell нужна глобальная регистрация.

НЕ ТРОГАТЬ: миграции БД, схема Prisma, backend, track-N файлы (`PriceHistory`, `/compare`, `/price-history`).

## Scope трека L (что доделать)

### L2 — Offline shell через Service Worker

В `apps/web/public/sw.js` добавить (рядом с существующими `push`/`notificationclick`):

- Precache app shell: `/`, `/offline`, `/manifest.webmanifest`, логотип, системные иконки. Версионирование через константу `CACHE_VERSION`, активация чистит старые кэши.
- Runtime стратегии:
  - `cache-first` для `/_next/static/*`, `/icons/*`, шрифтов
  - `stale-while-revalidate` для `/api/catalog/*` (редко меняется), документов Next.js ISR
  - `network-first` с fallback на cache для навигационных запросов (HTML)
  - Для API `/api/listings`, `/api/me/*` — всегда network, без кэша (динамика)
- При network-fail для навигации — отдать `/offline`.
- Создать страницу `apps/web/src/app/offline/page.tsx` — простая (логотип, текст «Нет соединения», кнопка «Повторить»).

### L3 — Install prompt

- Компонент `apps/web/src/components/pwa/InstallPrompt.tsx`:
  - Слушает `beforeinstallprompt`, хранит event
  - Показывает banner с CTA «Установить приложение» только если:
    - не iOS Safari (у них нет этого события; для iOS — отдельный текстовый tooltip с инструкцией «Поделиться -> На экран "Домой"»)
    - пользователь посетил сайт >= 3 раз (localStorage-счётчик `avto05:visits`)
    - не показано «позже»/«не показывать» (localStorage `avto05:install-prompt:dismissed`)
  - По клику «Установить» — вызывает `prompt()` и трекает outcome
  - По клику «Позже» — скрывает на 7 дней
- Монтируется в `apps/web/src/app/layout.tsx` (client component)

### L4 — Глобальная регистрация SW + PWA meta

- Создать `apps/web/src/components/pwa/ServiceWorkerRegister.tsx` (client):
  - На `mount` регистрирует `/sw.js` с scope `/`, если `'serviceWorker' in navigator` и `process.env.NODE_ENV === 'production'`
  - Слушает `updatefound` -> на новый SW показывает toast «Доступно обновление» с кнопкой reload
- Подключить в `apps/web/src/app/layout.tsx`
- Важно: существующий код в `NotificationPreferencesView.tsx` оставить, но сделать его устойчивым — если SW уже зарегистрирован глобально, не регистрировать повторно (`navigator.serviceWorker.ready` или проверка `getRegistration()`).
- Добавить в `<head>` layout.tsx:
  - `<meta name="apple-mobile-web-app-capable" content="yes" />`
  - `<meta name="apple-mobile-web-app-status-bar-style" content="default" />`
  - `<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />`

### L5 — Lighthouse PWA audit

- Запустить Lighthouse (`pnpm --filter web build && pnpm --filter web start` + `npx lighthouse http://localhost:3000 --only-categories=pwa`)
- Цель: >= 90 PWA score
- Исправить все criticals из отчёта

## Правила

- Mobile-first, светлая тема, цвета логотипа из `DESIGN_SYSTEM.md`
- Все UI-тексты — через `next-intl` в `apps/web/messages/ru.json`
- TypeScript strict, без `any`
- Не добавлять зависимости без согласования. Если нужен Workbox — обоснуй в отчёте, НЕ СТАВЬ САМ. Попробуй написать SW вручную — он небольшой.
- Писать тесты на нетривиальную логику (стратегии SW тяжело тестировать юнитами — e2e через Playwright с `context.setOffline(true)` для offline-сценария)
- Не трогать backend, схему БД, track-N файлы

## Definition of Done

1. `pnpm lint && pnpm typecheck` зелёные
2. `pnpm --filter web build` без warnings
3. Lighthouse PWA >= 90
4. Manual smoke:
   - Открыть `/`, в DevTools -> Application -> Service Workers — активен
   - Application -> Manifest — корректно парсится, иконки на месте
   - Offline mode -> обновить страницу — показывает `/offline` shell вместо «Нет соединения» Chrome
   - `beforeinstallprompt` тригерится (проверить через DevTools -> Application -> Manifest -> «Add to homescreen»)
5. Web Push (трек H) по-прежнему работает — смок `/me/notification-preferences` -> подписка -> получение push
6. Создать `D:\www\projects\avto05.ru\docs\CHANGELOG-track-L.md` со списком изменений
7. Создать `D:\www\projects\avto05.ru\HANDOVER-track-L.md` (что сделано, что отложено, как проверить)

## Отчёт

По завершении верни короткий отчёт:

- Что закрыто (L2/L3/L4/L5)
- Lighthouse PWA score
- Deviations от плана (если есть — почему)
- Cross-cutting долги для следующей фазы (если выявил)
- Список изменённых/созданных файлов

Не трогай `docs/ROADMAP.md` без явной инструкции.
