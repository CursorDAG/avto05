import { expect, test } from '@playwright/test';

test.describe('PWA offline shell', () => {
  test('SW регистрируется и precache содержит app shell', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // ServiceWorkerRegister намеренно не регистрирует SW в dev-сборке
    // (NODE_ENV !== 'production' → return): иначе HMR ломается кэшем. E2E идёт
    // против next dev, поэтому регистрируем sw.js сами — проверяем precache
    // app shell, а не факт автозагрузки в проде.
    await page.evaluate(async () => {
      const existing = await navigator.serviceWorker.getRegistration('/');
      if (!existing) {
        await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      }
      await navigator.serviceWorker.ready;
    });

    await page.waitForFunction(
      async () => {
        const cache = await caches.open('avto05-v1-precache');
        const keys = await cache.keys();
        return keys.length >= 7;
      },
      undefined,
      { timeout: 15_000 },
    );

    const precache = await page.evaluate(async () => {
      const cache = await caches.open('avto05-v1-precache');
      const keys = await cache.keys();
      return keys.map((r) => new URL(r.url).pathname).sort();
    });

    expect(precache).toEqual(
      expect.arrayContaining([
        '/',
        '/offline',
        '/manifest.webmanifest',
        '/icons/icon-192.png',
        '/icons/icon-512.png',
        '/icons/apple-touch-icon.png',
        '/icons/badge-72.png',
      ]),
    );
  });

  test('/offline рендерит shell с заголовком и кнопкой «Повторить»', async ({ page }) => {
    await page.goto('/offline');
    await expect(page.getByRole('heading', { level: 1, name: /Нет соединения/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Повторить/ })).toBeVisible();
  });
});
