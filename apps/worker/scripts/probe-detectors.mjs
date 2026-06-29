import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadBlurDetectors } from '../src/blur/models.js';

const here = dirname(fileURLToPath(import.meta.url));
const modelsDir = join(here, '..', 'models');

async function makeSyntheticPlateImage(): Promise<Buffer> {
  // 800x600 чёрный фон с белым прямоугольником в центре (имитация номера)
  const width = 800;
  const height = 600;
  const plateX = 260;
  const plateY = 380;
  const plateW = 280;
  const plateH = 70;

  const raw = Buffer.alloc(width * height * 3, 30);
  // Белый прямоугольник с чёрным текстом-подобием
  for (let y = plateY; y < plateY + plateH; y += 1) {
    for (let x = plateX; x < plateX + plateW; x += 1) {
      const idx = (y * width + x) * 3;
      raw[idx] = 240;
      raw[idx + 1] = 240;
      raw[idx + 2] = 240;
    }
  }
  // Чёрные "символы" внутри — вертикальные полосы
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

  return sharp(raw, { raw: { width, height, channels: 3 } }).jpeg({ quality: 90 }).toBuffer();
}

async function main() {
  const img = await makeSyntheticPlateImage();
  const meta = await sharp(img).metadata();
  console.log('image:', meta.width, 'x', meta.height);

  const bundle = await loadBlurDetectors({ modelsDir });
  console.log('stub=', bundle.stub, 'reason=', bundle.reason, 'detectors=', bundle.detectors.map((d) => d.kind));

  for (const detector of bundle.detectors) {
    const t0 = Date.now();
    const detections = await detector.detect(img, meta.width!, meta.height!);
    const t1 = Date.now();
    console.log(
      `${detector.kind}: ${detections.length} detections in ${t1 - t0}ms`,
      detections.slice(0, 5).map((d) => ({
        x: d.x,
        y: d.y,
        w: d.w,
        h: d.h,
        score: +d.score.toFixed(3),
      })),
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
