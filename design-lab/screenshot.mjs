import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, '..', 'apps', 'web', 'package.json'));
const { chromium } = require('@playwright/test');

const widths = [1920, 1440, 768, 390];
const only = process.argv.slice(2);
const files = fs.readdirSync(here)
  .filter((f) => /^0\d-.*\.html$/.test(f))
  .filter((f) => only.length === 0 || only.some((o) => f.startsWith(o)))
  .sort();
const browser = await chromium.launch({ channel: 'chrome' });

for (const file of files) {
  const name = path.basename(file, '.html');
  for (const w of widths) {
    const page = await browser.newPage({ viewport: { width: w, height: w === 390 ? 844 : 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    await page.goto('file:///' + here.replace(/\\/g, '/') + '/' + file, { waitUntil: 'load', timeout: 60000 });
    await page.evaluate(() => document.fonts && document.fonts.ready);
    await page.waitForTimeout(600);
    const info = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      return {
        scrollWidth: document.documentElement.scrollWidth,
        viewport: vw,
        height: document.body.scrollHeight,
        brokenImages: [...document.images].filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src.split('/').pop()),
        font: getComputedStyle(document.body).fontFamily.split(',')[0],
      };
    });
    await page.screenshot({ path: path.join(here, 'shots', name + '-' + w + '.png'), fullPage: true });
    if (w === 1440) {
      const preview = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await preview.goto('file:///' + here.replace(/\\/g, '/') + '/' + file, { waitUntil: 'load' });
      await preview.evaluate(() => document.fonts && document.fonts.ready);
      await preview.waitForTimeout(600);
      await preview.screenshot({ path: path.join(here, 'shots', 'preview-' + name + '.png') });
      await preview.close();
    }
    console.log(name, w, JSON.stringify(info), errors.length ? 'JS-ERR: ' + errors.slice(0, 2).join(' | ') : 'ok');
    await page.close();
  }
}
await browser.close();
