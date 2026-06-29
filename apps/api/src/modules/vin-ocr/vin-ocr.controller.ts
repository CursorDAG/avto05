import { VIN_OCR_ALLOWED_MIME, type VinOcrRecognizeResponseDto } from '@avto05/validators';
import {
  BadRequestException,
  Controller,
  Inject,
  PayloadTooLargeException,
  Post,
  Req,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { FastifyRequest } from 'fastify';

import { Public } from '../../common/auth/public.decorator.js';

import { VinOcrService } from './vin-ocr.service.js';

export const VIN_OCR_MAX_BYTES = 10 * 1024 * 1024;

@Controller('vin')
@Public()
@Throttle({ default: { limit: 30, ttl: 60_000 } })
export class VinOcrController {
  constructor(@Inject(VinOcrService) private readonly service: VinOcrService) {}

  @Post('recognize')
  async recognize(@Req() req: FastifyRequest): Promise<VinOcrRecognizeResponseDto> {
    if (typeof req.isMultipart !== 'function' || !req.isMultipart()) {
      throw new BadRequestException({
        code: 'VIN_OCR_NOT_MULTIPART',
        message: 'Ожидается multipart/form-data с полем "image".',
      });
    }

    let part: Awaited<ReturnType<NonNullable<FastifyRequest['file']>>> | undefined;
    try {
      part = await req.file({ limits: { fileSize: VIN_OCR_MAX_BYTES, files: 1 } });
    } catch (err) {
      if (isFileSizeError(err)) {
        throw new PayloadTooLargeException({
          code: 'VIN_OCR_FILE_TOO_LARGE',
          message: `Файл превышает лимит ${VIN_OCR_MAX_BYTES} байт.`,
        });
      }
      throw err;
    }

    if (!part) {
      throw new BadRequestException({
        code: 'VIN_OCR_NO_FILE',
        message: 'Поле "image" обязательно.',
      });
    }

    const mime = part.mimetype.toLowerCase();
    if (!(VIN_OCR_ALLOWED_MIME as readonly string[]).includes(mime)) {
      throw new UnsupportedMediaTypeException({
        code: 'VIN_OCR_UNSUPPORTED_MIME',
        message: `Поддерживаются только: ${VIN_OCR_ALLOWED_MIME.join(', ')}.`,
      });
    }

    let buffer: Buffer;
    try {
      buffer = await part.toBuffer();
    } catch (err) {
      if (isFileSizeError(err)) {
        throw new PayloadTooLargeException({
          code: 'VIN_OCR_FILE_TOO_LARGE',
          message: `Файл превышает лимит ${VIN_OCR_MAX_BYTES} байт.`,
        });
      }
      throw err;
    }

    if (buffer.length === 0) {
      throw new BadRequestException({
        code: 'VIN_OCR_EMPTY_FILE',
        message: 'Загруженный файл пуст.',
      });
    }

    return this.service.recognize(buffer);
  }
}

function isFileSizeError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: string }).code;
  return code === 'FST_REQ_FILE_TOO_LARGE' || code === 'FST_FILES_LIMIT';
}
