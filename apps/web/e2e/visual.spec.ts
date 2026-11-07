import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'desktop', width: 1440, height: 900 },
];

const PAGES = [
  { name: 'home', path: '/' },
  { name: 'search', path: '/search' },
  { name: 'brands', path: '/brands' },
  { name: 'dismantlers', path: '/dismantlers' },
];

for (const vp of VIEWPORTS) {
  for (const p of PAGES) {
    test(`${p.name} — ${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(p.path);
      // Баннер монтируется после гидратации — ждём его, иначе он попадёт в кадр.
      await page.waitForTimeout(500);
      const accept = page.getByRole('button', { name: /Принять/i });
      if (await accept.count()) {
        await accept.first().click();
        await page.waitForTimeout(300);
      }
      await page.mouse.move(1, 1);
      await page.waitForTimeout(1200);

      await expect(page).toHaveScreenshot(`${p.name}-${vp.name}.png`, {
        fullPage: false,
        animations: 'disabled',
        // Таймер срочных объявлений тикает каждую секунду — исключаем из сравнения.
        mask: [page.locator('[role="timer"]')],
        maxDiffPixels: 120,
      });
    });
  }
}
