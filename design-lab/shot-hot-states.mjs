
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, '..', 'apps', 'web', 'package.json'));
const { chromium } = require('@playwright/test');
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto('file:///' + here.replace(/\\/g, '/') + '/04-showcase.html', { waitUntil: 'load' });
await page.evaluate(() => document.fonts && document.fonts.ready);
const shell = page.locator('.card-shell').first();
await shell.scrollIntoViewIfNeeded();
await page.waitForTimeout(400);
const box = await shell.boundingBox();
const scrollY = await page.evaluate(() => window.scrollY);
const clip = { x: box.x - 70, y: box.y + scrollY - 70, width: box.width + 360, height: box.height + 140 };
await page.hover('.card.is-hot', { position: { x: 160, y: 200 } });
const counts = [];
for (let i = 0; i < 4; i++) {
  await page.waitForTimeout(320);
  counts.push(await page.locator('.hot-sparks i').count());
  await page.screenshot({ path: path.join(here, 'shots', 'hot-hover-' + i + '.png'), clip, fullPage: true });
}
console.log('sparks count', JSON.stringify(counts), 'errors', errors.length ? errors[0].slice(0, 120) : 'none');
await browser.close();
