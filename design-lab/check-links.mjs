
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, '..', 'apps', 'web', 'package.json'));
const { chromium } = require('@playwright/test');
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto('file:///' + here.replace(/\\/g, '/') + '/04-showcase.html', { waitUntil: 'load' });
await page.evaluate(() => document.fonts && document.fonts.ready);
const card = page.locator('.card').first();
await card.scrollIntoViewIfNeeded();
await page.waitForTimeout(300);
const box = await card.boundingBox();
console.log('card box', JSON.stringify(box));
const at = async (x, y) => page.evaluate(({ x, y }) => {
  const el = document.elementFromPoint(x, y);
  return el ? el.tagName + '.' + String(el.className) : null;
}, { x, y });
console.log('image ->', await at(box.x + box.width / 2, box.y + 40));
console.log('price ->', await at(box.x + 40, box.y + box.height - 70));
console.log('fav ->', await at(box.x + box.width - 24, box.y + 26));
const heroCard = page.locator('.pc-2');
console.log('hero:', await heroCard.evaluate((el) => el.tagName + ' href=' + el.getAttribute('href')));
const hb = await heroCard.boundingBox();
console.log('hero hover lift target at top strip:', await at(hb.x + 100, hb.y + 20));
await browser.close();
