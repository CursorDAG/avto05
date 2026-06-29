import sharp from 'file:///D:/www/projects/avto05.ru/node_modules/.pnpm/sharp@0.34.5/node_modules/sharp/lib/index.js';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const ROOT = resolve(process.cwd(), 'apps/web/public/icons');
const RED = '#E11D2B';

function markSvg(size, { maskable = false } = {}) {
  const pad = maskable ? size * 0.1 : 0;
  const inner = size - pad * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <rect width="${size}" height="${size}" rx="${maskable ? 0 : size * 0.22}" fill="${RED}"/>
    <g transform="translate(${pad} ${pad}) scale(${inner / 64})">
      <rect x="3" y="3" width="58" height="22" rx="11" fill="#FFFFFF" fill-opacity="0.10"/>
      <text x="32" y="48" font-family="Segoe UI Black, Arial Black, Inter, system-ui, sans-serif" font-weight="900" font-size="38" letter-spacing="-2.5" fill="#FFFFFF" text-anchor="middle">05</text>
    </g>
  </svg>`;
}

async function render(name, size, opts) {
  const svg = markSvg(size, opts);
  const buf = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
  await writeFile(resolve(ROOT, name), buf);
  console.log('wrote', name, size);
}

await render('icon-192.png', 192);
await render('icon-512.png', 512);
await render('icon-192-maskable.png', 192, { maskable: true });
await render('icon-512-maskable.png', 512, { maskable: true });
await render('apple-touch-icon.png', 180);
console.log('done');
