import sharp from 'sharp';

import type { WorkerEnv } from '../config/env.js';

export type Variant = 'thumb' | 'card' | 'full';
export type Format = 'avif' | 'webp' | 'jpeg';

export const VARIANT_SIZES: Record<Variant, number> = {
  thumb: 320,
  card: 640,
  full: 1920,
};

export interface RenderedVariant {
  variant: Variant;
  format: Format;
  buffer: Buffer;
  width: number;
  height: number;
  contentType: string;
}

export interface ProcessedImage {
  width: number;
  height: number;
  variants: RenderedVariant[];
}

const FORMAT_CONTENT_TYPE: Record<Format, string> = {
  avif: 'image/avif',
  webp: 'image/webp',
  jpeg: 'image/jpeg',
};

function ext(format: Format): string {
  return format === 'jpeg' ? 'jpg' : format;
}

export function variantKey(
  baseKey: string,
  variant: Variant,
  format: Format,
): string {
  // listings/{listingId}/photos/{ulid}.ext → listings/{listingId}/photos/{ulid}/{variant}.{format-ext}
  const dot = baseKey.lastIndexOf('.');
  const base = dot > 0 ? baseKey.slice(0, dot) : baseKey;
  return `${base}/${variant}.${ext(format)}`;
}

export async function processImage(
  input: Buffer,
  env: WorkerEnv,
): Promise<ProcessedImage> {
  // Базовый pipeline: автоповорот по EXIF orientation, удаление EXIF.
  const oriented = await sharp(input).rotate().withMetadata({}).toBuffer();
  const meta = await sharp(oriented).metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;

  const variants: RenderedVariant[] = [];
  for (const variant of Object.keys(VARIANT_SIZES) as Variant[]) {
    const target = VARIANT_SIZES[variant];
    const sized = sharp(oriented).resize({
      width: target,
      withoutEnlargement: true,
    });
    const pre = await sized.toBuffer({ resolveWithObject: true });

    for (const format of ['avif', 'webp', 'jpeg'] as Format[]) {
      const encoder = sharp(pre.data);
      let buf: Buffer;
      if (format === 'avif') {
        buf = await encoder.avif({ quality: env.IMAGE_VARIANT_QUALITY_AVIF }).toBuffer();
      } else if (format === 'webp') {
        buf = await encoder.webp({ quality: env.IMAGE_VARIANT_QUALITY_WEBP }).toBuffer();
      } else {
        buf = await encoder
          .jpeg({ quality: env.IMAGE_VARIANT_QUALITY_JPEG, mozjpeg: true })
          .toBuffer();
      }
      variants.push({
        variant,
        format,
        buffer: buf,
        width: pre.info.width,
        height: pre.info.height,
        contentType: FORMAT_CONTENT_TYPE[format],
      });
    }
  }

  return { width, height, variants };
}
