
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, '..', 'apps', 'web', 'package.json'));
const { chromium } = require('@playwright/test');
const browser = await chromium.launch({ channel: 'chrome' });
const url = 'file:///' + here.replace(/\\/g, '/') + '/04-showcase.html';
for (const w of [1440, 390]) {
  const page = await browser.newPage({ viewport: { width: w, height: 900 } });
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.waitForTimeout(400);
  const el = page.locator('.brands').first();
  await el.screenshot({ path: path.join(here, 'shots', 'brands-' + w + '.png') });
  await page.close();
}
console.log('brands shots done');
await browser.close();
