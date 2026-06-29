import { createHash } from 'node:crypto';

import type { VinOcrCandidateDto, VinOcrRecognizeResponseDto } from '@avto05/validators';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import sharp from 'sharp';

import { REDIS } from '../../common/redis/redis.module.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';

import { OCR_ENGINE, type OcrEngine } from './ocr-engine.js';
import { isVinChecksumValid, isVinShape } from './vin-checksum.js';

export interface VinOcrServiceResult extends VinOcrRecognizeResponseDto {
  cached: boolean;
}

const MAX_PIXELS = 2048;
const TARGET_WIDTH = 1600;
const VIN_LEN = 17;

@Injectable()
export class VinOcrService {
  private readonly logger = new Logger(VinOcrService.name);
  private readonly cacheTtlSec: number;

  constructor(
    @Inject(ENV) env: AppEnv,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(OCR_ENGINE) private readonly engine: OcrEngine,
  ) {
    this.cacheTtlSec = env.VIN_OCR_CACHE_TTL_SEC;
  }

  async recognize(buffer: Buffer): Promise<VinOcrServiceResult> {
    const hash = createHash('sha256').update(buffer).digest('hex');
    const cacheKey = `vin-ocr:${hash}`;

    const cached = await this.redis.get(cacheKey);
    if (cached) {
      try {
        const candidates = JSON.parse(cached) as VinOcrCandidateDto[];
        return { candidates, cached: true };
      } catch (err) {
        this.logger.warn(`cache parse failed for ${cacheKey}: ${(err as Error).message}`);
      }
    }

    const preprocessed = await this.preprocess(buffer);
    const ocr = await this.engine.recognize(preprocessed);
    const candidates = extractCandidates(ocr.text, ocr.confidence);

    await this.redis
      .set(cacheKey, JSON.stringify(candidates), 'EX', this.cacheTtlSec)
      .catch((err) => this.logger.warn(`cache set failed: ${(err as Error).message}`));

    return { candidates, cached: false };
  }

  // sharp: grayscale + normalize + resize до 1600px по ширине, но не больше
  // 2048×2048 (защита от DoS на больших фото). withoutEnlargement = false,
  // потому что для VIN на маленьких фото upscale улучшает распознавание.
  private async preprocess(buffer: Buffer): Promise<Buffer> {
    const meta = await sharp(buffer).metadata();
    const width = meta.width ?? TARGET_WIDTH;
    const height = meta.height ?? TARGET_WIDTH;

    const aspect = width / height;
    let outWidth = TARGET_WIDTH;
    let outHeight = Math.round(TARGET_WIDTH / aspect);
    if (outHeight > MAX_PIXELS) {
      outHeight = MAX_PIXELS;
      outWidth = Math.round(MAX_PIXELS * aspect);
    }
    if (outWidth > MAX_PIXELS) {
      outWidth = MAX_PIXELS;
      outHeight = Math.round(MAX_PIXELS / aspect);
    }

    return sharp(buffer)
      .rotate()
      .resize(outWidth, outHeight, { fit: 'inside' })
      .grayscale()
      .normalize()
      .toFormat('png')
      .toBuffer();
  }
}

// Substitute typical OCR confusions с буквами/цифрами, запрещёнными в VIN
// (I, O, Q), на ближайшие визуально похожие цифры — это позволяет восстановить
// VIN, который tesseract распознал как "WBADTI3..." вместо "WBADT13...".
function normalizeOcrText(raw: string): string {
  const upper = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return upper.replace(/I/g, '1').replace(/O/g, '0').replace(/Q/g, '0');
}

export function extractCandidates(
  rawText: string,
  baseConfidence: number,
): VinOcrCandidateDto[] {
  const cleaned = normalizeOcrText(rawText);
  if (cleaned.length < VIN_LEN) return [];

  const seen = new Map<string, VinOcrCandidateDto>();
  for (let i = 0; i <= cleaned.length - VIN_LEN; i++) {
    const sub = cleaned.slice(i, i + VIN_LEN);
    if (!isVinShape(sub)) continue;
    if (seen.has(sub)) continue;
    const valid = isVinChecksumValid(sub);
    seen.set(sub, {
      vin: sub,
      confidence: clamp01(baseConfidence),
      valid,
    });
  }

  // Сортировка: сначала прошедшие checksum, затем по confidence.
  return Array.from(seen.values()).sort((a, b) => {
    if (a.valid !== b.valid) return a.valid ? -1 : 1;
    return b.confidence - a.confidence;
  });
}

function clamp01(x: number): number {
  if (!Number.isFinite(x)) return 0;
  if (x < 0) return 0;
  if (x > 1) return 1;
  return x;
}
