
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, '..', 'apps', 'web', 'package.json'));
const { chromium } = require('@playwright/test');
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await page.goto('file:///' + here.replace(/\\/g, '/') + '/04-showcase.html', { waitUntil: 'load' });
await page.evaluate(() => document.fonts && document.fonts.ready);
const shell = page.locator('.card-shell').first();
await shell.scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
const box = await shell.boundingBox();
const scrollY = await page.evaluate(() => window.scrollY);
await page.screenshot({
  path: path.join(here, 'shots', 'hot-mobile.png'),
  fullPage: true,
  clip: { x: 0, y: box.y + scrollY - 30, width: 390, height: box.height + 60 },
});
console.log('mobile hot done');
await browser.close();
