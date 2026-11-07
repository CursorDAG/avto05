
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, '..', 'apps', 'web', 'package.json'));
const { chromium } = require('@playwright/test');
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await page.goto('file:///' + here.replace(/\\/g, '/') + '/04-showcase.html', { waitUntil: 'load' });
await page.evaluate(() => document.fonts && document.fonts.ready);
const shell = page.locator('.card-shell').first();
await shell.scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
const box = await shell.boundingBox();
const scrollY = await page.evaluate(() => window.scrollY);
const clip = { x: box.x - 24, y: box.y + scrollY - 46, width: box.width + 48, height: box.height + 70 };
for (let i = 0; i < 3; i++) {
  await page.waitForTimeout(750);
  await page.screenshot({ path: path.join(here, 'shots', 'hot-frame-' + i + '.png'), clip, fullPage: true });
}
console.log('hot clips done', JSON.stringify(clip));
await browser.close();
