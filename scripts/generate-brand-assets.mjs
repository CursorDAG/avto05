#!/usr/bin/env node
/**
 * Сборка брендовых растровых ассетов из мастер-файлов design/brand.
 *
 * Мастер-файлы (PNG/ICO из дизайнерского пакета) — единственный источник правды.
 * Этот скрипт раскладывает производные по приложениям, чтобы иконки сайта, PWA,
 * админки и мобильного приложения нельзя было обновить вразнобой.
 *
 * Запуск: node scripts/generate-brand-assets.mjs
 */
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..');
const SOURCE = resolve(repoRoot, 'design', 'brand');
const requireFromWeb = createRequire(join(repoRoot, 'apps', 'web', 'package.json'));
const sharp = requireFromWeb('sharp');

const BRAND_BLUE = { r: 0x03, g: 0x43, b: 0x78 };
const INK = { r: 0x0f, g: 0x17, b: 0x2a };

let written = 0;

function rel(p) {
  return p.slice(repoRoot.length + 1).replace(/\\/g, '/');
}

async function copyAsset(from, to) {
  await mkdir(dirname(to), { recursive: true });
  await copyFile(from, to);
  written += 1;
  console.log('  copy  ' + rel(to));
}

async function writePng(pipeline, to) {
  await mkdir(dirname(to), { recursive: true });
  await pipeline.png({ compressionLevel: 9 }).toFile(to);
  written += 1;
  console.log('  png   ' + rel(to));
}

async function writeWebp(pipeline, to) {
  await mkdir(dirname(to), { recursive: true });
  await pipeline.webp({ quality: 82, alphaQuality: 70, effort: 6 }).toFile(to);
  written += 1;
  console.log('  webp  ' + rel(to));
}

async function resizeSquare(from, to, size) {
  await writePng(
    sharp(from).resize(size, size, { fit: 'cover', kernel: 'lanczos3' }),
    to,
  );
}

async function resizeWidth(from, to, width, height) {
  await writePng(
    sharp(from).resize({ width, height, fit: 'contain', kernel: 'lanczos3' }),
    to,
  );
}

/** Перекрашивает монохромный белый знак в любой цвет, сохраняя альфу. */
async function recolorWhite(from, to, color) {
  const meta = await sharp(from).metadata();
  const alpha = await sharp(from).ensureAlpha().extractChannel('alpha').toBuffer();
  const solid = sharp({
    create: { width: meta.width, height: meta.height, channels: 3, background: color },
  });
  await writePng(solid.joinChannel(alpha), to);
}

function circleSvg(size, radius) {
  const c = size / 2;
  return Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '">' +
      '<circle cx="' + c + '" cy="' + c + '" r="' + radius + '" fill="#ffffff"/></svg>',
  );
}

async function badgeIcon() {
  const size = 72;
  const inner = 58;
  const icon = await sharp(join(SOURCE, 'app_icon_1024.png'))
    .resize(inner, inner, { fit: 'cover' })
    .composite([{ input: circleSvg(inner, inner / 2), blend: 'dest-in' }])
    .png()
    .toBuffer();

  const canvas = sharp({
    create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  });
  const target = resolve(repoRoot, 'apps', 'web', 'public', 'icons', 'badge-72.png');
  await mkdir(dirname(target), { recursive: true });
  await canvas.composite([{ input: icon, gravity: 'center' }]).png().toFile(target);
  written += 1;
  console.log('  badge ' + rel(target));
}

async function ogImage() {
  const width = 1200;
  const height = 630;
  const logo = await sharp(join(SOURCE, 'monochrome_white.png'))
    .resize({ width: 860, fit: 'contain' })
    .toBuffer();
  const target = resolve(repoRoot, 'apps', 'web', 'public', 'og-image.png');
  await sharp({
    create: { width, height, channels: 4, background: { ...BRAND_BLUE, alpha: 1 } },
  })
    .composite([{ input: logo, gravity: 'center' }])
    .png({ compressionLevel: 9 })
    .toFile(target);
  written += 1;
  console.log('  og    ' + rel(target));
}

async function mobileSplash() {
  const width = 1284;
  const height = 2778;
  const logo = await sharp(join(SOURCE, 'monochrome_white.png'))
    .resize({ width: 720, fit: 'contain' })
    .toBuffer();
  const target = resolve(repoRoot, 'apps', 'mobile', 'assets', 'splash.png');
  await sharp({
    create: { width, height, channels: 4, background: { ...BRAND_BLUE, alpha: 1 } },
  })
    .composite([{ input: logo, gravity: 'center' }])
    .png({ compressionLevel: 9 })
    .toFile(target);
  written += 1;
  console.log('  splash ' + rel(target));
}

async function main() {
  console.log('Brand assets → ' + rel(SOURCE));
  console.log('\nweb:');
  await copyAsset(join(SOURCE, 'favicon.ico'), resolve(repoRoot, 'apps', 'web', 'public', 'favicon.ico'));
  await copyAsset(join(SOURCE, 'android-chrome-192x192.png'), resolve(repoRoot, 'apps', 'web', 'public', 'icons', 'icon-192.png'));
  await copyAsset(join(SOURCE, 'android-chrome-512x512.png'), resolve(repoRoot, 'apps', 'web', 'public', 'icons', 'icon-512.png'));
  await copyAsset(join(SOURCE, 'apple-touch-icon.png'), resolve(repoRoot, 'apps', 'web', 'public', 'icons', 'apple-touch-icon.png'));
  await resizeSquare(join(SOURCE, 'maskable-512x512.png'), resolve(repoRoot, 'apps', 'web', 'public', 'icons', 'icon-192-maskable.png'), 192);
  await copyAsset(join(SOURCE, 'maskable-512x512.png'), resolve(repoRoot, 'apps', 'web', 'public', 'icons', 'icon-512-maskable.png'));
  await copyAsset(join(SOURCE, 'horizontal_logo.png'), resolve(repoRoot, 'apps', 'web', 'public', 'logo-horizontal.png'));
  await copyAsset(join(SOURCE, 'stacked_logo.png'), resolve(repoRoot, 'apps', 'web', 'public', 'logo-stacked.png'));
  await copyAsset(join(SOURCE, 'monochrome_white.png'), resolve(repoRoot, 'apps', 'web', 'public', 'logo-white.png'));
  await badgeIcon();
  await ogImage();

  console.log('\nadmin:');
  await resizeSquare(join(SOURCE, 'app_icon_1024.png'), resolve(repoRoot, 'apps', 'admin', 'src', 'app', 'icon.png'), 512);
  await copyAsset(join(SOURCE, 'favicon.ico'), resolve(repoRoot, 'apps', 'admin', 'src', 'app', 'favicon.ico'));
  await copyAsset(join(SOURCE, 'apple-touch-icon.png'), resolve(repoRoot, 'apps', 'admin', 'src', 'app', 'apple-icon.png'));

  console.log('\nui:');
  await writeWebp(
    sharp(join(SOURCE, 'horizontal_logo.png')).resize({ width: 560, fit: 'contain' }),
    resolve(repoRoot, 'packages', 'ui', 'assets', 'logo', 'logo-horizontal.webp'),
  );
  await copyAsset(join(SOURCE, 'horizontal_logo.png'), resolve(repoRoot, 'packages', 'ui', 'assets', 'logo', 'logo-horizontal.png'));
  await copyAsset(join(SOURCE, 'android-chrome-512x512.png'), resolve(repoRoot, 'packages', 'ui', 'assets', 'logo', 'logo-mark.png'));
  await resizeWidth(join(SOURCE, 'monochrome_white.png'), resolve(repoRoot, 'packages', 'ui', 'assets', 'logo', 'logo-mono-light.png'), 560, 172);
  await recolorWhite(join(SOURCE, 'monochrome_white.png'), resolve(repoRoot, 'packages', 'ui', 'assets', 'logo', 'logo-mono-dark.png'), INK);

  console.log('\nmobile:');
  await copyAsset(join(SOURCE, 'app_icon_1024.png'), resolve(repoRoot, 'apps', 'mobile', 'assets', 'icon.png'));
  await resizeSquare(join(SOURCE, 'maskable-512x512.png'), resolve(repoRoot, 'apps', 'mobile', 'assets', 'adaptive-icon.png'), 1024);
  await resizeSquare(join(SOURCE, 'app_icon_1024.png'), resolve(repoRoot, 'apps', 'mobile', 'assets', 'favicon.png'), 48);
  await mobileSplash();
  await copyAsset(join(SOURCE, 'app_icon_1024.png'), resolve(repoRoot, 'apps', 'mobile', 'assets', 'store', 'app-store-icon.png'));
  await copyAsset(join(SOURCE, 'google_play_512.png'), resolve(repoRoot, 'apps', 'mobile', 'assets', 'store', 'google-play-icon.png'));

  console.log('\nDone: ' + written + ' files.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
