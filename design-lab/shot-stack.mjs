
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, '..', 'apps', 'web', 'package.json'));
const { chromium } = require('@playwright/test');
const browser = await chromium.launch({ channel: 'chrome' });
const url = 'file:///' + here.replace(/\\/g, '/') + '/04-showcase.html';
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(url, { waitUntil: 'load' });
await page.evaluate(() => document.fonts && document.fonts.ready);
await page.waitForTimeout(400);

for (const i of [1, 2, 3]) {
  await page.hover('.pc-' + i, { position: { x: 120, y: 24 } });
  await page.waitForTimeout(550);
  await page.screenshot({ path: path.join(here, 'shots', 'stack-hover-' + i + '.png'), clip: { x: 780, y: 70, width: 540, height: 640 } });
  await page.mouse.move(5, 5);
  await page.waitForTimeout(350);
}

// keyboard focus
let hit = null;
for (let i = 0; i < 25; i++) {
  await page.keyboard.press('Tab');
  const cls = await page.evaluate(() => document.activeElement && document.activeElement.className);
  if (typeof cls === 'string' && /pc-[123]/.test(cls)) { hit = cls; break; }
}
const fv = await page.evaluate(() => document.activeElement.matches(':focus-visible'));
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(here, 'shots', 'stack-focus.png'), clip: { x: 780, y: 70, width: 540, height: 640 } });
console.log('focused:', hit, 'focus-visible:', fv);

const hrefs = await page.evaluate(() => [...document.querySelectorAll('.photo-card')].map((a) => a.tagName + ':' + a.getAttribute('href')));
console.log(JSON.stringify(hrefs));
await browser.close();
