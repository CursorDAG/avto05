// [track-O4] Юнит-тест blur.service. Onnxruntime не требуется — прокидываем
// мок-детекторы напрямую. sharp — реальный, работает с маленьким JPEG,
// который генерируется тут же.

import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';

import {
  applyBlur,
  blurredKeyFor,
  processBlurJob,
  type BlurStorage,
} from '../blur.service.js';
import type { BlurDetector, Detection } from '../models.js';

function makeLog() {
  return { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() };
}

async function makeJpeg(width = 200, height = 120): Promise<Buffer> {
  // Градиент + два контрастных квадрата, чтобы blur был визуально различим
  // (тест сравнивает средний цвет внутри bbox до/после).
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 3;
      raw[idx] = (x * 255) / width;
      raw[idx + 1] = (y * 255) / height;
      raw[idx + 2] = 128;
    }
  }
  // квадрат номера: красный
  for (let y = 40; y < 70; y += 1) {
    for (let x = 20; x < 80; x += 1) {
      const idx = (y * width + x) * 3;
      raw[idx] = 255;
      raw[idx + 1] = 0;
      raw[idx + 2] = 0;
    }
  }
  return sharp(raw, { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 90 })
    .toBuffer();
}

function makeStorage(): BlurStorage & {
  uploads: Array<{ key: string; body: Buffer; contentType: string }>;
  downloads: string[];
  files: Map<string, Buffer>;
} {
  const files = new Map<string, Buffer>();
  const uploads: Array<{ key: string; body: Buffer; contentType: string }> = [];
  const downloads: string[] = [];
  return {
    files,
    uploads,
    downloads,
    async download(key) {
      downloads.push(key);
      const buf = files.get(key);
      if (!buf) throw new Error(`missing ${key}`);
      return buf;
    },
    async upload(key, body, contentType) {
      uploads.push({ key, body, contentType });
      files.set(key, body);
    },
    publicUrl(key) {
      return `https://cdn.example.test/${key}`;
    },
  };
}

function makePrisma(photo: { id: string; listingId: string; blurredAt: Date | null } | null) {
  const findUnique = vi.fn().mockResolvedValue(photo);
  const update = vi.fn().mockResolvedValue({});
  return {
    prisma: { listingPhoto: { findUnique, update } } as never,
    findUnique,
    update,
  };
}

describe('blurredKeyFor', () => {
  it('добавляет суффикс -blurred и расширение .jpg', () => {
    expect(blurredKeyFor('listings/l1/photos/abc.jpg')).toBe(
      'listings/l1/photos/abc-blurred.jpg',
    );
    expect(blurredKeyFor('foo/bar/baz.png')).toBe('foo/bar/baz-blurred.jpg');
    expect(blurredKeyFor('nodots')).toBe('nodots-blurred.jpg');
  });
});

describe('applyBlur', () => {
  it('без детекций возвращает валидный JPEG', async () => {
    const jpeg = await makeJpeg();
    const out = await applyBlur(jpeg, [], 200, 120);
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe('jpeg');
    expect(meta.width).toBe(200);
    expect(meta.height).toBe(120);
  });

  it('накладывает blur на bbox — пиксели внутри bbox меняются', async () => {
    const jpeg = await makeJpeg();
    const bbox: Detection = { x: 20, y: 40, w: 60, h: 30, score: 0.9, kind: 'plate' };

    const beforeStats = await sharp(jpeg)
      .extract({ left: 20, top: 40, width: 60, height: 30 })
      .stats();
    const out = await applyBlur(jpeg, [bbox], 200, 120);
    const afterStats = await sharp(out)
      .extract({ left: 20, top: 40, width: 60, height: 30 })
      .stats();

    // Bbox изначально был чистый красный → mean R ~250, mean G/B ~ <10.
    // После blur в bbox подмешиваются соседние (серый градиент) пиксели,
    // mean R падает, mean G растёт. Достаточно проверить хоть одно изменение.
    const beforeMeanR = beforeStats.channels[0]!.mean;
    const beforeMeanG = beforeStats.channels[1]!.mean;
    const afterMeanR = afterStats.channels[0]!.mean;
    const afterMeanG = afterStats.channels[1]!.mean;
    expect(afterMeanR).toBeLessThan(beforeMeanR);
    expect(afterMeanG).toBeGreaterThan(beforeMeanG);

    // Файл остаётся валидным JPEG такого же размера.
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe('jpeg');
    expect(meta.width).toBe(200);
  });
});

describe('processBlurJob', () => {
  const input = { listingId: 'l1', photoId: 'p1', fileKey: 'listings/l1/photos/abc.jpg' };

  it('stub-режим: не падает, не трогает БД, статус skipped', async () => {
    const { prisma, update } = makePrisma({ id: 'p1', listingId: 'l1', blurredAt: null });
    const storage = makeStorage();
    storage.files.set(input.fileKey, await makeJpeg());
    const log = makeLog();

    const res = await processBlurJob(input, {
      prisma,
      storage,
      detectors: [],
      stub: true,
      log,
    });

    expect(res.status).toBe('skipped');
    expect(res.reason).toBe('stub-mode');
    expect(update).not.toHaveBeenCalled();
    expect(storage.uploads).toEqual([]);
    expect(log.warn).toHaveBeenCalled();
  });

  it('photo не найдено → status: not-found', async () => {
    const { prisma, update } = makePrisma(null);
    const storage = makeStorage();
    const log = makeLog();

    const res = await processBlurJob(input, {
      prisma,
      storage,
      detectors: [],
      stub: false,
      log,
    });

    expect(res.status).toBe('not-found');
    expect(update).not.toHaveBeenCalled();
    expect(storage.uploads).toEqual([]);
  });

  it('listingId mismatch → not-found', async () => {
    const { prisma, update } = makePrisma({ id: 'p1', listingId: 'l-other', blurredAt: null });
    const storage = makeStorage();
    const log = makeLog();

    const res = await processBlurJob(input, {
      prisma,
      storage,
      detectors: [],
      stub: false,
      log,
    });

    expect(res.status).toBe('not-found');
    expect(update).not.toHaveBeenCalled();
  });

  it('полный pipeline: download → detect → blur → upload → update', async () => {
    const fakeDetector: BlurDetector = {
      kind: 'plate',
      detect: vi
        .fn()
        .mockResolvedValue([{ x: 20, y: 40, w: 60, h: 30, score: 0.9, kind: 'plate' }]),
    };
    const fakeFaceDetector: BlurDetector = {
      kind: 'face',
      detect: vi.fn().mockResolvedValue([]),
    };
    const { prisma, findUnique, update } = makePrisma({
      id: 'p1',
      listingId: 'l1',
      blurredAt: null,
    });
    const storage = makeStorage();
    storage.files.set(input.fileKey, await makeJpeg());
    const log = makeLog();
    const now = new Date('2026-05-02T10:00:00Z');

    const res = await processBlurJob(input, {
      prisma,
      storage,
      detectors: [fakeDetector, fakeFaceDetector],
      stub: false,
      log,
      now: () => now,
    });

    expect(res.status).toBe('done');
    expect(res.detections).toBe(1);
    expect(res.blurredKey).toBe('listings/l1/photos/abc-blurred.jpg');
    expect(findUnique).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledOnce();
    expect(update.mock.calls[0]![0]).toMatchObject({
      where: { id: 'p1' },
      data: {
        blurredAt: now,
        hasPlate: true,
        hasFace: false,
      },
    });
    expect(storage.uploads).toHaveLength(1);
    expect(storage.uploads[0]!.key).toBe('listings/l1/photos/abc-blurred.jpg');
    expect(storage.uploads[0]!.contentType).toBe('image/jpeg');

    // Выходной буфер — валидный JPEG
    const outMeta = await sharp(storage.uploads[0]!.body).metadata();
    expect(outMeta.format).toBe('jpeg');
  });

  it('если один детектор падает — второй продолжает работать, pipeline не валится', async () => {
    const broken: BlurDetector = {
      kind: 'plate',
      detect: vi.fn().mockRejectedValue(new Error('boom')),
    };
    const ok: BlurDetector = {
      kind: 'face',
      detect: vi.fn().mockResolvedValue([{ x: 10, y: 10, w: 20, h: 20, score: 0.8, kind: 'face' }]),
    };
    const { prisma, update } = makePrisma({ id: 'p1', listingId: 'l1', blurredAt: null });
    const storage = makeStorage();
    storage.files.set(input.fileKey, await makeJpeg());
    const log = makeLog();

    const res = await processBlurJob(input, {
      prisma,
      storage,
      detectors: [broken, ok],
      stub: false,
      log,
    });

    expect(res.status).toBe('done');
    expect(res.detections).toBe(1);
    expect(update).toHaveBeenCalledOnce();
    expect(update.mock.calls[0]![0].data).toMatchObject({ hasFace: true, hasPlate: false });
    expect(log.error).toHaveBeenCalled();
  });
});
