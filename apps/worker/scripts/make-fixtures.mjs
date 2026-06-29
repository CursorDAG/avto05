// Генератор фикстур для real-inference тестов blur-pipeline.
// Запускать вручную: `node --import @swc-node/register/esm-register apps/worker/scripts/make-fixtures.mjs`.
// Полученный JPEG коммитится вместе с репо — модели могут отсутствовать, а
// фикстура стабильна и нужна тесту всегда.

import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';

const here = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(here, '..', 'src', 'blur', '__tests__', 'fixtures');

async function main() {
  await mkdir(fixturesDir, { recursive: true });

  const width = 800;
  const height = 600;
  const plateX = 260;
  const plateY = 380;
  const plateW = 280;
  const plateH = 70;

  const raw = Buffer.alloc(width * height * 3, 30);
  for (let y = plateY; y < plateY + plateH; y += 1) {
    for (let x = plateX; x < plateX + plateW; x += 1) {
      const idx = (y * width + x) * 3;
      raw[idx] = 240;
      raw[idx + 1] = 240;
      raw[idx + 2] = 240;
    }
  }
  for (let i = 0; i < 6; i += 1) {
    const cx = plateX + 30 + i * 40;
    for (let y = plateY + 15; y < plateY + plateH - 15; y += 1) {
      for (let x = cx; x < cx + 20; x += 1) {
        const idx = (y * width + x) * 3;
        raw[idx] = 20;
        raw[idx + 1] = 20;
        raw[idx + 2] = 20;
      }
    }
  }

  const jpeg = await sharp(raw, { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 90 })
    .toBuffer();

  const target = join(fixturesDir, 'sample-with-plate.jpg');
  await writeFile(target, jpeg);
  console.log(`wrote ${target} (${jpeg.length} bytes)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
