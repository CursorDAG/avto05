#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sharp = require('../../worker/node_modules/sharp');

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..', '..', '..');
const publicIcons = resolve(repoRoot, 'apps', 'web', 'public', 'icons');

const BRAND_RED = '#E11D2B';
const WHITE = '#FFFFFF';

function anyIconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
    <rect width="512" height="512" rx="96" fill="${BRAND_RED}"/>
    <text x="256" y="360" font-family="Inter, system-ui, sans-serif" font-weight="800" font-size="336" fill="${WHITE}" text-anchor="middle" letter-spacing="-12">A</text>
    <rect x="112" y="400" width="288" height="24" rx="12" fill="${WHITE}" opacity="0.85"/>
  </svg>`;
}

function maskableIconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
    <rect width="512" height="512" fill="${BRAND_RED}"/>
    <text x="256" y="336" font-family="Inter, system-ui, sans-serif" font-weight="800" font-size="240" fill="${WHITE}" text-anchor="middle" letter-spacing="-8">A</text>
    <rect x="176" y="368" width="160" height="18" rx="9" fill="${WHITE}" opacity="0.85"/>
  </svg>`;
}

function badgeSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72">
    <circle cx="36" cy="36" r="32" fill="${WHITE}"/>
    <text x="36" y="50" font-family="Inter, system-ui, sans-serif" font-weight="800" font-size="42" fill="${BRAND_RED}" text-anchor="middle" letter-spacing="-1">A</text>
  </svg>`;
}

async function writePng(svg, size, file) {
  const target = resolve(publicIcons, file);
  const png = await sharp(Buffer.from(svg)).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
  await writeFile(target, png);
  console.log(`  ✔ ${file} (${png.byteLength} B)`);
}

async function main() {
  await mkdir(publicIcons, { recursive: true });
  console.log('Generating PWA icons →', publicIcons);
  await writePng(anyIconSvg(), 192, 'icon-192.png');
  await writePng(anyIconSvg(), 512, 'icon-512.png');
  await writePng(maskableIconSvg(), 192, 'icon-192-maskable.png');
  await writePng(maskableIconSvg(), 512, 'icon-512-maskable.png');
  await writePng(badgeSvg(), 72, 'badge-72.png');
  await writePng(anyIconSvg(), 180, 'apple-touch-icon.png');
  console.log('Done.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
