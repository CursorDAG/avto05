// Генерирует тестовые JPEG'и с напечатанным VIN'ом — для смок-теста полного
// pipeline (sharp → tesseract → regex → checksum) без зависимости от
// внешних фотобанков. Запуск:
//   pnpm --filter @avto05/api exec tsx \
//     src/modules/vin-ocr/__tests__/fixtures/gen-fixtures.ts
//
// Результат: vin-WBADT43483G023549.jpg, vin-1HGCM82633A004352.jpg в этой
// же директории. Контроллер-spec оба не использует (там OCR замокан, чтобы
// тесты были hermetic), но они нужны для ручного e2e-прогона на cold cache,
// см. README модуля.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const VINS = ['WBADT43483G023549', '1HGCM82633A004352'] as const;

function svgWithText(vin: string): Buffer {
  const w = 800;
  const h = 200;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <rect width="100%" height="100%" fill="white"/>
  <text x="50%" y="50%" font-family="Courier New, monospace" font-size="64"
        font-weight="bold" fill="black" text-anchor="middle"
        dominant-baseline="middle" letter-spacing="6">${vin}</text>
</svg>`;
  return Buffer.from(svg, 'utf8');
}

async function main(): Promise<void> {
  const here = dirname(fileURLToPath(import.meta.url));
  mkdirSync(here, { recursive: true });
  for (const vin of VINS) {
    const buf = await sharp(svgWithText(vin)).jpeg({ quality: 92 }).toBuffer();
    const out = join(here, `vin-${vin}.jpg`);
    writeFileSync(out, buf);
    console.info(`wrote ${out} (${buf.length} bytes)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
