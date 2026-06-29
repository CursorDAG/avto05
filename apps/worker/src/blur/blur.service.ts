// [track-O4] Основная логика O4: скачать оригинал → инференс обоих детекторов
// → наложить Gaussian blur на bbox → загрузить обработанную версию в S3 с
// суффиксом `-blurred.jpg` → обновить ListingPhoto.
//
// Хранилище: добавляем отдельный blurred-вариант рядом с оригиналом. Оригинал
// в S3 не перезаписываем — ResponsibleDisclosure: модератор/суд может захотеть
// увидеть исходник. Публичный URL формируется из blurredPlateUrl, остальные
// варианты (`listing.image` pipeline) — независимы.

import type { PrismaClient } from '@avto05/db';
import sharp from 'sharp';

import type { BlurDetector, Detection } from './models.js';

export interface BlurStorage {
  download(key: string): Promise<Buffer>;
  upload(key: string, body: Buffer, contentType: string): Promise<void>;
  publicUrl(key: string): string;
}

export interface BlurLogger {
  info: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
  debug: (...args: unknown[]) => void;
}

export interface ProcessBlurJobInput {
  listingId: string;
  photoId: string;
  fileKey: string;
}

export interface ProcessBlurJobDeps {
  prisma: Pick<PrismaClient, 'listingPhoto'>;
  storage: BlurStorage;
  detectors: BlurDetector[];
  stub: boolean;
  log: BlurLogger;
  now?: () => Date;
}

export interface ProcessBlurJobResult {
  status: 'done' | 'skipped' | 'not-found';
  detections: number;
  blurredKey?: string;
  reason?: string;
}

const BLUR_SIGMA = 24;
// Небольшой padding вокруг bbox, чтобы не оставлять читаемые края номера/лица.
const BBOX_PADDING_RATIO = 0.08;

export function blurredKeyFor(fileKey: string): string {
  const dot = fileKey.lastIndexOf('.');
  const base = dot > 0 ? fileKey.slice(0, dot) : fileKey;
  return `${base}-blurred.jpg`;
}

export async function processBlurJob(
  input: ProcessBlurJobInput,
  deps: ProcessBlurJobDeps,
): Promise<ProcessBlurJobResult> {
  const { prisma, storage, detectors, stub, log } = deps;
  const now = deps.now ?? (() => new Date());

  const photo = await prisma.listingPhoto.findUnique({
    where: { id: input.photoId },
    select: { id: true, listingId: true, blurredAt: true },
  });
  if (!photo || photo.listingId !== input.listingId) {
    log.warn({ photoId: input.photoId }, 'blur: photo missing or mismatched listing');
    return { status: 'not-found', detections: 0 };
  }

  if (stub || detectors.length === 0) {
    log.warn(
      { photoId: input.photoId },
      'blur skipped: model not found (stub mode) — leaving blurredAt = null',
    );
    return { status: 'skipped', detections: 0, reason: 'stub-mode' };
  }

  const original = await storage.download(input.fileKey);
  const meta = await sharp(original).metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  if (width === 0 || height === 0) {
    log.warn({ photoId: input.photoId }, 'blur: cannot read image dimensions');
    return { status: 'skipped', detections: 0, reason: 'bad-image' };
  }

  const allDetections: Detection[] = [];
  for (const detector of detectors) {
    try {
      const found = await detector.detect(original, width, height);
      allDetections.push(...found);
    } catch (err) {
      log.error(
        { photoId: input.photoId, kind: detector.kind, err: (err as Error).message },
        'blur: detector failed',
      );
    }
  }

  const blurredBuffer = await applyBlur(original, allDetections, width, height);
  const blurredKey = blurredKeyFor(input.fileKey);
  await storage.upload(blurredKey, blurredBuffer, 'image/jpeg');

  const hasPlate = allDetections.some((d) => d.kind === 'plate');
  const hasFace = allDetections.some((d) => d.kind === 'face');

  await prisma.listingPhoto.update({
    where: { id: input.photoId },
    data: {
      blurredAt: now(),
      blurredPlateUrl: storage.publicUrl(blurredKey),
      hasPlate,
      hasFace,
    },
  });

  log.info(
    {
      photoId: input.photoId,
      detections: allDetections.length,
      hasPlate,
      hasFace,
    },
    'blur: done',
  );
  return { status: 'done', detections: allDetections.length, blurredKey };
}

export async function applyBlur(
  original: Buffer,
  detections: Detection[],
  width: number,
  height: number,
): Promise<Buffer> {
  if (detections.length === 0) {
    // Всё равно пересохраняем в jpeg, чтобы blurredPlateUrl всегда был валидным
    // и имел одинаковый content-type. Для не-меняющих sharp-копий sharp
    // автоматически убирает EXIF → дополнительный бенефит для приватности.
    return sharp(original).jpeg({ quality: 85, mozjpeg: true }).toBuffer();
  }

  // Генерируем размытую копию всего изображения, затем композитим поверх
  // оригинала только bbox-маски.
  const blurred = await sharp(original)
    .blur(BLUR_SIGMA)
    .removeAlpha()
    .toBuffer();

  const overlays = detections
    .map((d) => padBox(d, width, height))
    .filter((b) => b.w > 0 && b.h > 0)
    .map((b) => ({
      input: blurred,
      left: 0,
      top: 0,
      blend: 'over' as const,
      ...cropOverlay(b),
    }));

  // Sharp позволяет задать обрезку через `extract` в `input`, но здесь проще
  // заранее вырезать нужные куски из blurred-буфера.
  const tiles = await Promise.all(
    overlays.map((o) =>
      sharp(blurred)
        .extract({ left: o.extractLeft, top: o.extractTop, width: o.extractW, height: o.extractH })
        .toBuffer(),
    ),
  );

  return sharp(original)
    .composite(
      overlays.map((o, i) => ({
        input: tiles[i]!,
        left: o.extractLeft,
        top: o.extractTop,
      })),
    )
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();
}

function padBox(d: Detection, maxW: number, maxH: number): Detection {
  const padX = Math.round(d.w * BBOX_PADDING_RATIO);
  const padY = Math.round(d.h * BBOX_PADDING_RATIO);
  const x = Math.max(0, d.x - padX);
  const y = Math.max(0, d.y - padY);
  const right = Math.min(maxW, d.x + d.w + padX);
  const bottom = Math.min(maxH, d.y + d.h + padY);
  return { ...d, x, y, w: right - x, h: bottom - y };
}

interface OverlayBox {
  extractLeft: number;
  extractTop: number;
  extractW: number;
  extractH: number;
}

function cropOverlay(d: Detection): OverlayBox {
  return {
    extractLeft: d.x,
    extractTop: d.y,
    extractW: d.w,
    extractH: d.h,
  };
}
