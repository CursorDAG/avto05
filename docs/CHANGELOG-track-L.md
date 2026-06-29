# CHANGELOG — Track L (PWA доводка)

**Дата:** 2026-05-02
**Phase:** 3
**Status:** closed, 2026-05-02, label `v0.3.0-L`.

## Вошло под label `v0.3.0-L`

- L1 — Manifest + иконки (закрыто ранее, включено под label для полноты).
- L2 — Offline shell в `sw.js` (precache, runtime strategies, `/offline` route).
- L3 — Install prompt (`InstallPrompt.tsx`, iOS tooltip, visits/dismiss gating).
- L4 — Глобальная регистрация SW + PWA meta (`ServiceWorkerRegister.tsx`, apple-*, `controllerchange` guard).
- L5 — Lighthouse PWA audit, финальный score **1.00**.
- Drive-by — Auth CTA на мобильных (icon-CTA `LogIn` в `Header.tsx`).
- E2E — `apps/web/e2e/offline.spec.ts` (2 стабильных теста).
- Документация — `docs/CHANGELOG-track-L.md`, `HANDOVER-track-L.md`.

## Resume

Полный PWA-флоу: precache app shell, runtime-стратегии, offline fallback, install prompt, глобальная регистрация SW в production, PWA meta-теги, e2e smoke. Web Push (трек H) сохранён без изменений. Lighthouse PWA = 1.00.

## L1 — Manifest и иконки (предыдущий заход)

- `apps/web/src/app/manifest.ts` — `MetadataRoute.Manifest` с theme_color `#E11D2B`, `start_url=/`, `display=standalone`, иконки 192/512 в any/maskable.
- `apps/web/public/icons/` — `icon-192.png`, `icon-512.png`, `icon-192-maskable.png`, `icon-512-maskable.png`, `apple-touch-icon.png`, `badge-72.png`.

## L2 — Offline shell в `sw.js`

- `apps/web/public/sw.js` расширен: precache (`PRECACHE_URLS` с `/`, `/offline`, `/manifest.webmanifest`, иконки), `CACHE_VERSION = 'avto05-v1'`, чистка старых кешей в `activate`.
- Runtime-стратегии в `fetch`-handler:
  - `cache-first` для `/_next/static/*`, `/icons/*`, шрифтов;
  - `stale-while-revalidate` для `/api/catalog/*`;
  - `network-first` с fallback в `/offline` для навигационных запросов;
  - `/api/listings*`, `/api/me/*` — без кэша (passthrough).
- Push/notificationclick listeners с трека H **не тронуты**; добавлен `message`-handler для `SKIP_WAITING`.
- `apps/web/src/app/offline/page.tsx` + `apps/web/src/components/pwa/OfflineView.tsx` — клиентский экран с логотипом, текстом и кнопкой «Повторить».

## L3 — Install prompt

- `apps/web/src/components/pwa/InstallPrompt.tsx` (client):
  - слушает `beforeinstallprompt`, прячет нативный баннер, поднимает свой;
  - триггер: `НЕ standalone`, визитов ≥ 3 (`avto05:visits` в localStorage), не dismissed (`avto05:install-prompt:dismissed` — TTL 7 дней);
  - iOS Safari — отдельный tooltip с инструкцией «Поделиться → На экран "Домой"» (без `prompt()`);
  - после установки/`appinstalled` — банер скрывается;
  - dismiss → ставит TTL 7 дней.
- Смонтирован в `apps/web/src/app/layout.tsx`.

## L4 — Глобальная регистрация SW + PWA meta

- `apps/web/src/components/pwa/ServiceWorkerRegister.tsx` (client):
  - регистрирует `/sw.js` со scope `/` только в `process.env.NODE_ENV === 'production'` и при наличии `serviceWorker` в navigator;
  - использует `getRegistration()` чтобы не перерегистрироваться поверх существующей подписки;
  - на `updatefound` показывает toast «Доступно обновление» с кнопкой «Обновить» → `postMessage({ type: 'SKIP_WAITING' })`;
  - `controllerchange` reload триггерится **только** после явного `applyUpdate()` пользователя (`userTriggeredUpdate` ref), иначе на первой установке `clients.claim()` вызвал бы spurious reload, ломающий e2e и UX в свежей вкладке.
- `apps/web/src/components/notifications/NotificationPreferencesView.tsx`:
  - `subscribePush` теперь использует `navigator.serviceWorker.getRegistration('/')` и регистрирует SW только если нет — это сохраняет работоспособность Web Push в dev (где `ServiceWorkerRegister` молчит).
- `apps/web/src/app/layout.tsx`:
  - добавлены `<meta name="apple-mobile-web-app-capable" content="yes" />`, `<meta name="apple-mobile-web-app-status-bar-style" content="default" />`, `<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />`;
  - `<InstallPrompt />` и `<ServiceWorkerRegister />` подключены внутри `NextIntlClientProvider`.

## L5 — Lighthouse PWA audit

- `pnpm --filter web build` — ✅ без warnings.
- `pnpm --filter web start` + `npx lighthouse@11 http://127.0.0.1:3000/ --only-categories=pwa --quiet --chrome-flags="--headless --no-sandbox"`.
- **PWA score: 1.00 (100/100)**, все аудиты пройдены.
- Lighthouse 12 удалил PWA-категорию из core scoring, поэтому для DoD используем **Lighthouse 11** (последний major с PWA-категорией).

## Drive-by — Auth CTA на мобильных

В первом замере PWA = 0.88 — фейлил `content-width` (header overflowed на 412px viewport, лишних 26px). Минимальный fix в `apps/web/src/components/layout/Header.tsx`:

- На мобильных (`< sm`) ghost-кнопка «Войти» заменена на компактную icon-кнопку (lucide `LogIn`, 40×40 hit area) с `aria-label`. На `≥ sm` — текстовая кнопка как раньше.
- Auth-flow на мобильных **не сломан**: иконка ведёт на `/login`, без необходимости открывать `/me` через middleware-redirect.
- После фикса PWA = 1.00.

## E2E

- `apps/web/e2e/offline.spec.ts` — два стабильных теста:
  1. SW регистрируется + precache содержит ожидаемые 7 URL (`/`, `/offline`, `/manifest.webmanifest`, 4 иконки).
  2. `/offline` рендерит shell с заголовком и кнопкой «Повторить».
- Прогон: 2 passed, ~1.2s. Прогнали 3× подряд для подтверждения стабильности.
- **Полный navigation-fallback под `context.setOffline(true)` намеренно НЕ автоматизирован**: Playwright/Chromium offline-эмуляция блокирует SW response для top-level navigation на network-layer, и в DOM возвращается `chrome-error://chromewebdata/`. Это известное взаимодействие, не баг SW. Контракт fetch-handler покрыт через precache-инвариант.

## i18n

- Добавлен namespace `pwa.*` в `apps/web/messages/ru.json`:
  - `pwa.offline.{title,subtitle,retry}`;
  - `pwa.install.{title,subtitle,install,later,iosTitle,iosSubtitle,dismiss}`;
  - `pwa.update.{available,reload}`.

## Тесты и проверки

- `pnpm --filter web lint` — ✅
- `pnpm --filter web typecheck` — ✅
- `pnpm lint` (workspace) — ✅
- `pnpm typecheck` (workspace) — ✅
- `pnpm --filter web build` — ✅
- `npx playwright test offline.spec.ts` — ✅ 2 passed (стабильно × 3 прогона).
- Lighthouse PWA = **1.00**.
- Smoke (CDP):
  - `/manifest.webmanifest` → 200, валидный JSON;
  - `/sw.js` → 200;
  - `/offline` → 200, статичная страница;
  - `getRegistration('/')` → активный SW, `controller` populated;
  - `caches.keys()` → `['avto05-v1-precache', 'avto05-v1-pages', 'avto05-v1-static']`;
  - `caches.match('/offline')` → cached;
  - `beforeinstallprompt` → triggered (preventDefault + custom UI).

## Зависимости

- **Не добавлены.** Workbox не установлен — SW написан вручную (~170 строк, читается, проверяется глазами).

## Файлы

### Новые

- `apps/web/src/app/offline/page.tsx`
- `apps/web/src/components/pwa/OfflineView.tsx`
- `apps/web/src/components/pwa/InstallPrompt.tsx`
- `apps/web/src/components/pwa/ServiceWorkerRegister.tsx`
- `apps/web/e2e/offline.spec.ts`
- `docs/CHANGELOG-track-L.md`
- `HANDOVER-track-L.md`

### Изменённые

- `apps/web/public/sw.js` — добавлены precache + runtime-стратегии (push/notificationclick сохранены).
- `apps/web/src/app/layout.tsx` — PWA meta в `<head>`, монтаж InstallPrompt + ServiceWorkerRegister.
- `apps/web/src/components/notifications/NotificationPreferencesView.tsx` — `getRegistration()` перед `register()`.
- `apps/web/src/components/layout/Header.tsx` — drive-by fix overflow на мобильных + icon-CTA `LogIn`.
- `apps/web/messages/ru.json` — namespace `pwa.*`.
