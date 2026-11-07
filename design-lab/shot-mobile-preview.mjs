
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, '..', 'apps', 'web', 'package.json'));
const { chromium } = require('@playwright/test');
const browser = await chromium.launch({ channel: 'chrome' });
const files = fs.readdirSync(here).filter((f) => /^0\d-.*\.html$/.test(f)).sort();
for (const file of files) {
  const name = path.basename(file, '.html');
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto('file:///' + here.replace(/\\/g, '/') + '/' + file, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(here, 'shots', 'preview-' + name + '-390.png') });
  await page.close();
}
console.log('mobile previews done');
await browser.close();
