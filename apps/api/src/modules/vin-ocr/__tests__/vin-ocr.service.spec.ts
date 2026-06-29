import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { OcrEngine } from '../ocr-engine.js';
import { VinOcrService, extractCandidates } from '../vin-ocr.service.js';

function makeJpeg(): Promise<Buffer> {
  // Простейшая 100×100 JPEG с серым квадратом — достаточна для проверки
  // конвейера preprocess (sharp не падает, буфер валидный).
  return sharp({
    create: { width: 100, height: 100, channels: 3, background: '#808080' },
  })
    .jpeg()
    .toBuffer();
}

function makeRedis(store = new Map<string, string>()) {
  return {
    store,
    get: vi.fn(async (key: string) => store.get(key) ?? null),
    set: vi.fn(async (key: string, value: string) => {
      store.set(key, value);
      return 'OK' as const;
    }),
  };
}

function makeEngine(result: { text: string; confidence: number }): OcrEngine {
  return {
    recognize: vi.fn(async () => result),
    shutdown: vi.fn(async () => undefined),
  };
}

function makeService(
  engine: OcrEngine,
  redis: ReturnType<typeof makeRedis>,
  env = { VIN_OCR_LANG: 'eng', VIN_OCR_CACHE_TTL_SEC: 3600 },
) {
  return new VinOcrService(
    env as never,
    redis as unknown as never,
    engine,
  );
}

describe('extractCandidates', () => {
  it('выцепляет VIN из зашумлённого текста', () => {
    const noisy = 'VIN: 1HG CM82633A004352\nColor: Blue';
    const out = extractCandidates(noisy, 0.9);
    expect(out.map((c) => c.vin)).toContain('1HGCM82633A004352');
    const match = out.find((c) => c.vin === '1HGCM82633A004352');
    expect(match?.valid).toBe(true);
    expect(match?.confidence).toBeCloseTo(0.9);
  });

  it('подменяет I→1 / O→0 / Q→0, позволяя восстановить VIN', () => {
    // Настоящий VIN 1HGCM82633A004352 (валидный). Подкладываем OCR-артефакт,
    // где tesseract распознал '1' как 'I' и '0' как 'O'.
    const raw = 'IHGCM82633AOO4352';
    const out = extractCandidates(raw, 0.5);
    expect(out[0]?.vin).toBe('1HGCM82633A004352');
    expect(out[0]?.valid).toBe(true);
  });

  it('пустой текст → пустой массив', () => {
    expect(extractCandidates('', 0.9)).toEqual([]);
    expect(extractCandidates('abc', 0.9)).toEqual([]);
  });

  it('сортирует: сначала checksum-валидные, потом остальные', () => {
    // Два 17-символьных окна: одно валидное, одно рандомное.
    const text = '1HGCM82633A004352 AAAAAAAAAAAAAAAAA';
    const out = extractCandidates(text, 0.7);
    expect(out[0]?.vin).toBe('1HGCM82633A004352');
    expect(out[0]?.valid).toBe(true);
    // Все валидные должны идти раньше всех невалидных.
    const firstInvalidIdx = out.findIndex((c) => !c.valid);
    if (firstInvalidIdx !== -1) {
      const tail = out.slice(firstInvalidIdx);
      expect(tail.every((c) => !c.valid)).toBe(true);
    }
  });
});

describe('VinOcrService.recognize', () => {
  let jpeg: Buffer;
  beforeEach(async () => {
    jpeg = await makeJpeg();
  });

  it('прогоняет buffer через preprocess + engine и возвращает кандидатов', async () => {
    const engine = makeEngine({ text: 'VIN 1HGCM82633A004352 ok', confidence: 0.88 });
    const redis = makeRedis();
    const svc = makeService(engine, redis);
    const res = await svc.recognize(jpeg);
    expect(res.cached).toBe(false);
    expect(res.candidates[0]?.vin).toBe('1HGCM82633A004352');
    expect(res.candidates[0]?.valid).toBe(true);
    expect(engine.recognize).toHaveBeenCalledOnce();
    expect(redis.set).toHaveBeenCalledOnce();
  });

  it('повторный запрос на тот же файл берёт ответ из Redis (engine не зовётся)', async () => {
    const engine = makeEngine({ text: '1HGCM82633A004352', confidence: 0.88 });
    const redis = makeRedis();
    const svc = makeService(engine, redis);

    const first = await svc.recognize(jpeg);
    expect(first.cached).toBe(false);

    const second = await svc.recognize(jpeg);
    expect(second.cached).toBe(true);
    expect(second.candidates).toEqual(first.candidates);
    expect(engine.recognize).toHaveBeenCalledOnce();
  });

  it('кэш по sha256 — разные файлы вызывают engine независимо', async () => {
    const engine = makeEngine({ text: '1HGCM82633A004352', confidence: 0.7 });
    const redis = makeRedis();
    const svc = makeService(engine, redis);

    const other = await sharp({
      create: { width: 50, height: 50, channels: 3, background: '#000000' },
    })
      .jpeg()
      .toBuffer();

    await svc.recognize(jpeg);
    await svc.recognize(other);
    expect(engine.recognize).toHaveBeenCalledTimes(2);
  });

  it('возвращает пустой candidates[], если OCR ничего не дал', async () => {
    const engine = makeEngine({ text: 'just text', confidence: 0.5 });
    const redis = makeRedis();
    const svc = makeService(engine, redis);
    const res = await svc.recognize(jpeg);
    expect(res.candidates).toEqual([]);
    expect(res.cached).toBe(false);
  });
});
