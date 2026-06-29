// [track-T4] Real-inference тест blur-pipeline. Работает только если в
// `apps/worker/models/` лежат настоящие ONNX-файлы (см. models/README.md).
// Если моделей или onnxruntime-node нет — тест скипается gracefully, чтобы
// CI без сети не падал.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';

import { applyBlur, processBlurJob, type BlurStorage } from '../blur.service.js';
import { loadBlurDetectors } from '../models.js';

const here = dirname(fileURLToPath(import.meta.url));
const modelsDir = join(here, '..', '..', '..', 'models');
const fixturePath = join(here, 'fixtures', 'sample-with-plate.jpg');

const PLATE_MODEL = join(modelsDir, 'plate-detector.onnx');
const FACE_MODEL = join(modelsDir, 'face-detector.onnx');

const hasModels = existsSync(PLATE_MODEL) && existsSync(FACE_MODEL);
const hasFixture = existsSync(fixturePath);

async function meanColor(buf: Buffer, x: number, y: number, w: number, h: number) {
  const { data, info } = await sharp(buf)
    .extract({ left: x, top: y, width: w, height: h })
    .raw()
    .toBuffer({ resolveWithObject: true });
  let r = 0;
  let g = 0;
  let b = 0;
  const pixels = info.width * info.height;
  for (let i = 0; i < data.length; i += info.channels) {
    r += data[i]!;
    g += data[i + 1]!;
    b += data[i + 2]!;
  }
  return { r: r / pixels, g: g / pixels, b: b / pixels };
}

describe.skipIf(!hasModels || !hasFixture)('blur real inference (ONNX models)', () => {
  it('detects plate on synthetic fixture and produces blurred output', async () => {
    const original = readFileSync(fixturePath);
    const meta = await sharp(original).metadata();
    const origW = meta.width ?? 0;
    const origH = meta.height ?? 0;

    const bundle = await loadBlurDetectors({ modelsDir });
    expect(bundle.stub).toBe(false);
    expect(bundle.detectors.map((d) => d.kind).sort()).toEqual(['face', 'plate']);

    const plateDetector = bundle.detectors.find((d) => d.kind === 'plate');
    expect(plateDetector).toBeDefined();

    const detections = await plateDetector!.detect(original, origW, origH);
    expect(detections.length).toBeGreaterThan(0);

    // Фикстура содержит «номер» в области примерно (260,380)..(540,450).
    // Хотя бы один bbox должен перекрываться с этой областью.
    const gtCx = 400;
    const gtCy = 415;
    const hitsGroundTruth = detections.some(
      (d) => d.x < gtCx && d.x + d.w > gtCx && d.y < gtCy && d.y + d.h > gtCy,
    );
    expect(hitsGroundTruth).toBe(true);

    const blurred = await applyBlur(original, detections, origW, origH);
    const d = detections[0]!;
    const safeW = Math.min(d.w, origW - d.x);
    const safeH = Math.min(d.h, origH - d.y);
    const before = await meanColor(original, d.x, d.y, safeW, safeH);
    const after = await meanColor(blurred, d.x, d.y, safeW, safeH);

    // Внутри фиктивного «номера» чередуются чёрные символы и белый фон →
    // после blur средняя яркость стремится к серому (~130). До blur вариация
    // высокая. Достаточно простой проверки: mean заметно изменился.
    const delta =
      Math.abs(before.r - after.r) + Math.abs(before.g - after.g) + Math.abs(before.b - after.b);
    expect(delta).toBeGreaterThan(2);
  }, 30_000);

  it('processBlurJob in active mode writes blurredAt and uploads blurred variant', async () => {
    const original = readFileSync(fixturePath);
    const bundle = await loadBlurDetectors({ modelsDir });
    expect(bundle.stub).toBe(false);

    const files = new Map<string, Buffer>();
    files.set('listings/abc/photos/1.jpg', original);
    const storage: BlurStorage = {
      download: vi.fn(async (key: string): Promise<Buffer> => {
        const buf = files.get(key);
        if (!buf) throw new Error(`no ${key}`);
        return buf;
      }),
      upload: vi.fn(async (key: string, body: Buffer) => {
        files.set(key, body);
      }),
      publicUrl: vi.fn((key: string) => `https://cdn.test/${key}`),
    };

    const update = vi.fn(async () => ({}));
    const now = new Date('2026-05-04T08:00:00Z');
    const prisma = {
      listingPhoto: {
        findUnique: vi.fn(async () => ({
          id: 'photo-1',
          listingId: 'listing-1',
          blurredAt: null,
        })),
        update,
      },
    } as unknown as Parameters<typeof processBlurJob>[1]['prisma'];

    const result = await processBlurJob(
      { listingId: 'listing-1', photoId: 'photo-1', fileKey: 'listings/abc/photos/1.jpg' },
      {
        prisma,
        storage,
        detectors: bundle.detectors,
        stub: false,
        log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
        now: () => now,
      },
    );

    expect(result.status).toBe('done');
    expect(result.detections).toBeGreaterThan(0);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'photo-1' },
        data: expect.objectContaining({
          blurredAt: now,
          hasPlate: true,
          blurredPlateUrl: 'https://cdn.test/listings/abc/photos/1-blurred.jpg',
        }),
      }),
    );
    expect(files.has('listings/abc/photos/1-blurred.jpg')).toBe(true);
  }, 30_000);
});
