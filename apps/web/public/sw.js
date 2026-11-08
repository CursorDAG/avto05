/* [track-H] Web Push + [track-L] Offline shell.
 *
 * Push-логика (показ notification, notificationclick) была от трека H и сохраняется
 * без изменений. Добавлены precache app shell'а и runtime-стратегии для навигации,
 * статики Next.js и API.
 */

const CACHE_VERSION = 'avto05-v2';
const PRECACHE = `${CACHE_VERSION}-precache`;
const RUNTIME_STATIC = `${CACHE_VERSION}-static`;
const RUNTIME_PAGES = `${CACHE_VERSION}-pages`;
const RUNTIME_API = `${CACHE_VERSION}-api`;

const PRECACHE_URLS = [
  '/',
  '/offline',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/badge-72.png',
];

const OFFLINE_FALLBACK = '/offline';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PRECACHE);
      await Promise.all(
        PRECACHE_URLS.map(async (url) => {
          try {
            await cache.add(new Request(url, { cache: 'reload' }));
          } catch (_err) {
            /* отдельная иконка/страница может быть временно недоступна — не блокируем install */
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((n) => !n.startsWith(CACHE_VERSION))
          .map((n) => caches.delete(n)),
      );
      await self.clients.claim();
    })(),
  );
});

function isNextStatic(url) {
  return url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/');
}

function isFont(url) {
  return /\.(woff2?|ttf|otf)$/i.test(url.pathname);
}

function isCatalogApi(url) {
  return url.pathname.startsWith('/api/catalog/');
}

function isMutableApi(url) {
  return url.pathname.startsWith('/api/listings') || url.pathname.startsWith('/api/me/');
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok && response.type !== 'opaque') {
    cache.put(request, response.clone()).catch(() => {});
  }
  return response;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response && response.ok) cache.put(request, response.clone()).catch(() => {});
      return response;
    })
    .catch(() => undefined);
  return cached || (await network) || Response.error();
}

async function networkFirstPage(request) {
  const cache = await caches.open(RUNTIME_PAGES);
  try {
    const response = await fetch(request);
    if (response && response.ok) cache.put(request, response.clone()).catch(() => {});
    return response;
  } catch (_err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    const precache = await caches.open(PRECACHE);
    const offline = await precache.match(OFFLINE_FALLBACK);
    return offline || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (isMutableApi(url)) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstPage(request));
    return;
  }

  if (isNextStatic(url) || isFont(url)) {
    event.respondWith(cacheFirst(request, RUNTIME_STATIC));
    return;
  }

  if (isCatalogApi(url)) {
    event.respondWith(staleWhileRevalidate(request, RUNTIME_API));
    return;
  }
});

// Payload приходит от worker'а (apps/worker/src/services/providers/webpush.ts)
// как JSON {title, body, url?, icon?, badge?, tag?}. Если data нет или это не
// JSON (старые подписки, тестовые push) — показываем fallback-текст.
const PUSH_FALLBACK = {
  title: 'Avto05.ru',
  body: 'У вас новое уведомление',
  url: '/me/notifications',
};

function parsePushData(data) {
  if (!data) return {};
  try {
    const parsed = data.json();
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_err) {
    return {};
  }
}

self.addEventListener('push', (event) => {
  const payload = { ...PUSH_FALLBACK, ...parsePushData(event.data) };
  const options = {
    body: typeof payload.body === 'string' && payload.body ? payload.body : PUSH_FALLBACK.body,
    icon: typeof payload.icon === 'string' && payload.icon ? payload.icon : '/icons/icon-192.png',
    badge: typeof payload.badge === 'string' && payload.badge ? payload.badge : '/icons/badge-72.png',
    data: { url: safeSameOriginPath(payload.url) },
  };
  if (typeof payload.tag === 'string' && payload.tag) options.tag = payload.tag;
  event.waitUntil(
    self.registration.showNotification(
      typeof payload.title === 'string' && payload.title ? payload.title : PUSH_FALLBACK.title,
      options,
    ),
  );
});

// Только same-origin пути: payload формирует наш worker, но не превращаем
// notificationclick в open-redirect на чужой origin при ошибке в meta.url.
function safeSameOriginPath(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return PUSH_FALLBACK.url;
  try {
    const url = new URL(rawUrl, self.location.origin);
    if (url.origin !== self.location.origin) return PUSH_FALLBACK.url;
    return url.pathname + url.search + url.hash;
  } catch (_err) {
    return PUSH_FALLBACK.url;
  }
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const url = safeSameOriginPath(data.url);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          if ('navigate' in client) {
            // navigate может отклониться (cross-document/закрытие) — не мешаем focus
            client.navigate(url).catch(() => {});
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
      return undefined;
    }),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
