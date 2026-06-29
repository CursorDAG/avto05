# HANDOVER — Track L (PWA)

**Track closed 2026-05-02 as `v0.3.0-L`. Known deviations — см. секцию ниже.**

**Дата:** 2026-05-02
**Phase:** 3
**Closed:** L1 + L2 + L3 + L4 + L5 + drive-by (mobile auth CTA) + e2e
**Lighthouse PWA score:** 1.00 (Lighthouse 11)

## TL;DR для следующего агента

PWA готов и установим: `manifest.webmanifest`, активный service worker со scope `/`, precache app shell, offline-fallback на `/offline`, install prompt с фильтрами (visits ≥ 3, dismiss-окно 7 дней, отдельный путь для iOS), update toast. Web Push с трека H работает поверх — регистрация SW дедуплицирована через `getRegistration()`. На мобильных в Header — компактная icon-CTA на `/login`. E2E offline shell зелёный.

## Контракты, которые трек L держит

### `/sw.js`

- Глобальный SW, scope `/`. **Регистрируется только в production** — в dev-сборке `ServiceWorkerRegister` молчит.
- `CACHE_VERSION = 'avto05-v1'` — при следующем breaking change кешей **бампать** значение, чтобы `activate` снёс старые.
- Кеши: `avto05-v1-precache`, `avto05-v1-pages`, `avto05-v1-static`, `avto05-v1-api`.
- Push/notificationclick handlers — **не трогать без согласования с track H**.
- Поддерживает `postMessage({ type: 'SKIP_WAITING' })` от клиента.

### Routing matrix в SW

| URL pattern | Стратегия |
|---|---|
| `request.mode === 'navigate'` (HTML) | network-first → cache → `/offline` |
| `/_next/static/*`, `/icons/*`, `*.woff2?\|*.ttf\|*.otf` | cache-first |
| `/api/catalog/*` | stale-while-revalidate |
| `/api/listings*`, `/api/me/*` | passthrough (без кеша) |
| любой другой GET | passthrough |
| любой не-GET | passthrough |

Если добавляешь новый домен `/api/*` — определись со стратегией и обнови SW + этот документ.

### Localstorage keys (под трек L — не использовать в других треках)

- `avto05:visits` — счётчик визитов, инкрементится в `InstallPrompt` на mount.
- `avto05:install-prompt:dismissed` — unix ms, до которого баннер скрыт.

### i18n namespace

- Все строки PWA — в `pwa.*`. Не растекать по `common.*`.

### controllerchange reload — критично

`ServiceWorkerRegister` слушает `controllerchange` для авто-reload после applyUpdate, но **только когда пользователь явно нажал «Обновить»** (флаг `userTriggeredUpdate` ref). На первой установке SW в свежей вкладке `clients.claim()` тоже триггерит controllerchange — без флага это вызвало бы ничем не объяснимый reload и ломало бы Playwright-тесты + UX.

## Что HC (must-not-break)

1. **Web Push.** SW push/notificationclick listeners + `NotificationPreferencesView.subscribePush` через `getRegistration` сначала. Если кому-то нужно перерегистрировать SW — пользоваться `getRegistration() ?? register(...)` вместо безусловного `register()`, иначе подписка перезатрётся.
2. **`/offline` route.** Должна оставаться статичной (никаких server-side fetch'ей за данными), иначе SSR упадёт при отсутствии сети у edge-кеша.
3. **Manifest icons.** Trek L полагается на 192/512 `any/maskable` + `apple-touch-icon`. Замена иконок — через те же файлы в `apps/web/public/icons/`.
4. **`controllerchange` guard.** Не выпиливать `userTriggeredUpdate.current` проверку — без неё каждая первая загрузка делает reload в петлю с `clients.claim()`.

## Открытые задачи / cross-cutting долги

1. **Web Push payload encryption (track H, перенесено).**
   `sw.js` всё ещё ожидает либо пустой push, либо JSON в `event.data.text()`. Когда H закроет AES128GCM (`web-push` npm), payload станет шифрованным — формат внутри `push` handler уже корректный, но проверить, что `event.data.json()` не выкидывает.
2. **Lighthouse 12 PWA audit.**
   Lighthouse 12 убрал отдельную PWA-категорию из scoring; `lighthouse@11` остаётся для numeric score. CI должен пинить `lighthouse@11` в PWA-job. Если когда-то появится Lighthouse-Light PWA preset — переехать.
3. **Версионирование SW.**
   При каждом breaking-изменении SW (новые routes, payload схема push) — поднимать `CACHE_VERSION`. Сейчас `'avto05-v1'`. Не забыть в PR-чек-листе.
4. **E2E navigation-fallback под offline.**
   Текущий e2e покрывает precache-инвариант + рендер `/offline`-страницы. Полный navigation-сценарий (`context.setOffline(true)` → reload → SW отдаёт `/offline` shell) **не автоматизирован**: Playwright/Chromium offline-эмуляция блокирует ответ SW для top-level navigation на network-layer (DOM получает `chrome-error://chromewebdata/`). Это особенность связки Playwright+Chromium, не баг SW. Поведение проверяется руками в DevTools (Application → Service Workers → Offline → reload). Если в Playwright появится фикс — добавить тест.

## Команды для повторной проверки

```bash
# Build + start
pnpm --filter web build
pnpm --filter web start

# Lighthouse PWA (отдельный терминал)
npx --yes lighthouse@11 http://127.0.0.1:3000/ --only-categories=pwa \
  --chrome-flags="--headless --no-sandbox" \
  --output=json --output-path=/tmp/lh-pwa.json
node -e "const r=require('/tmp/lh-pwa.json'); console.log('PWA:', r.categories.pwa.score)"

# E2E
cd apps/web && npx playwright test offline.spec.ts

# Smoke в DevTools:
# Application → Service Workers → активный SW
# Application → Manifest → Manifest парсится без ошибок
# Network → Offline → reload → /offline отдаётся из cache
# Console → window.dispatchEvent(new Event('beforeinstallprompt')) — для отладки UI
```

## Файлы (см. CHANGELOG-track-L.md для полного списка)

### Новые

- `apps/web/src/app/offline/page.tsx`
- `apps/web/src/components/pwa/OfflineView.tsx`
- `apps/web/src/components/pwa/InstallPrompt.tsx`
- `apps/web/src/components/pwa/ServiceWorkerRegister.tsx`
- `apps/web/e2e/offline.spec.ts`

### Изменённые

- `apps/web/public/sw.js` (precache + runtime cache, push не тронут)
- `apps/web/src/app/layout.tsx` (meta + монтаж компонентов)
- `apps/web/src/components/notifications/NotificationPreferencesView.tsx`
- `apps/web/src/components/layout/Header.tsx` (icon-CTA `LogIn` на мобильных)
- `apps/web/messages/ru.json` (namespace `pwa.*`)
