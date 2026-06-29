import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

function loadSharp() {
  try {
    return require("sharp");
  } catch {
    const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
    return require(join(repoRoot, "node_modules", ".pnpm", "sharp@0.34.5", "node_modules", "sharp"));
  }
}

const sharp = loadSharp();

const __dirname = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = join(__dirname, "..", "assets");
const BRAND_RED = "#E11D2B";
const WHITE = "#FFFFFF";

function logoSvg(size, fontSize) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
      `<rect width="${size}" height="${size}" fill="${BRAND_RED}"/>` +
      `<text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" ` +
      `font-family="Inter, Arial, sans-serif" font-weight="800" font-size="${fontSize}" fill="${WHITE}">А</text>` +
      `</svg>`,
  );
}

function splashSvg(width, height, logoSize) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
      `<rect width="${width}" height="${height}" fill="${WHITE}"/>` +
      `<g transform="translate(${(width - logoSize) / 2}, ${(height - logoSize) / 2})">` +
      `<rect width="${logoSize}" height="${logoSize}" rx="${logoSize * 0.18}" fill="${BRAND_RED}"/>` +
      `<text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" ` +
      `font-family="Inter, Arial, sans-serif" font-weight="800" font-size="${logoSize * 0.6}" fill="${WHITE}">А</text>` +
      `</g></svg>`,
  );
}

async function ensureDir(p) {
  await mkdir(p, { recursive: true });
}

async function writePng(name, buffer) {
  const out = join(ASSETS_DIR, name);
  await writeFile(out, buffer);
  console.log(`✓ ${name} (${buffer.length} bytes)`);
}

async function main() {
  await ensureDir(ASSETS_DIR);

  const icon = await sharp(logoSvg(1024, 700)).png().toBuffer();
  await writePng("icon.png", icon);

  const adaptive = await sharp(logoSvg(1024, 600)).png().toBuffer();
  await writePng("adaptive-icon.png", adaptive);

  const splash = await sharp(splashSvg(1284, 2778, 512)).png().toBuffer();
  await writePng("splash.png", splash);

  const favicon = await sharp(logoSvg(48, 32)).png().toBuffer();
  await writePng("favicon.png", favicon);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
