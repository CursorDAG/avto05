import {
  ConfirmPhotoRequest,
  PhotoUploadUrlRequest,
  ReorderPhotosRequest,
} from '@avto05/validators';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  PayloadTooLargeException,
  Post,
  Req,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator.js';
import { zodPipe } from '../../common/pipes/zod-validation.pipe.js';
import { RateLimit } from '../../common/throttle/rate-limit.js';

import { ListingPhotosService } from './photos.service.js';

const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_PHOTO_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const PresignPipe = zodPipe(PhotoUploadUrlRequest);
const ConfirmPipe = zodPipe(ConfirmPhotoRequest);
const ReorderPipe = zodPipe(ReorderPhotosRequest);

type PresignBody = z.infer<typeof PhotoUploadUrlRequest>;
type ConfirmBody = z.infer<typeof ConfirmPhotoRequest>;
type ReorderBody = z.infer<typeof ReorderPhotosRequest>;

@Controller('listings')
export class ListingPhotosController {
  constructor(private readonly photos: ListingPhotosService) {}

  @Post(':id/photos/upload-url')
  @RateLimit('listingPhotoPresign')
  async presign(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(PresignPipe) body: PresignBody,
  ) {
    return this.photos.presignUpload(user, id, body);
  }

  // Прямая загрузка из браузера: multipart image → S3 → ListingPhoto.
  // Presigned URL остаётся для мобильного клиента/старых интеграций, но web
  // ходит сюда, потому что подпись считается на внутренний minio:9000.
  @Post(':id/photos/upload')
  @HttpCode(HttpStatus.CREATED)
  async upload(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
  ): Promise<{ id: string }> {
    if (typeof req.isMultipart !== 'function' || !req.isMultipart()) {
      throw new BadRequestException({
        code: 'PHOTO_NOT_MULTIPART',
        message: 'Ожидается multipart/form-data с полем "image".',
      });
    }

    let part: Awaited<ReturnType<NonNullable<FastifyRequest['file']>>> | undefined;
    try {
      part = await req.file({ limits: { fileSize: PHOTO_MAX_BYTES, files: 1 } });
    } catch (err) {
      if (isFileSizeError(err)) {
        throw new PayloadTooLargeException({
          code: 'PHOTO_TOO_LARGE',
          message: `Файл превышает лимит ${PHOTO_MAX_BYTES} байт.`,
        });
      }
      throw err;
    }
    if (!part) {
      throw new BadRequestException({
        code: 'PHOTO_NO_FILE',
        message: 'Поле "image" обязательно.',
      });
    }

    const contentType = part.mimetype.toLowerCase();
    if (!ALLOWED_PHOTO_MIME.has(contentType)) {
      throw new UnsupportedMediaTypeException({
        code: 'PHOTO_UNSUPPORTED_MIME',
        message: 'Поддерживаются JPEG, PNG, WebP, HEIC и HEIF.',
      });
    }

    let buffer: Buffer;
    try {
      buffer = await part.toBuffer();
    } catch (err) {
      if (isFileSizeError(err)) {
        throw new PayloadTooLargeException({
          code: 'PHOTO_TOO_LARGE',
          message: `Файл превышает лимит ${PHOTO_MAX_BYTES} байт.`,
        });
      }
      throw err;
    }

    return this.photos.upload(user, id, { buffer, contentType });
  }

  @Post(':id/photos')
  @HttpCode(HttpStatus.CREATED)
  async confirm(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(ConfirmPipe) body: ConfirmBody,
  ): Promise<{ id: string }> {
    return this.photos.confirm(user, id, body);
  }

  @Post(':id/photos/reorder')
  async reorder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(ReorderPipe) body: ReorderBody,
  ): Promise<{ ok: true }> {
    await this.photos.reorder(user, id, body);
    return { ok: true };
  }

  @Delete(':id/photos/:photoId')
  async deletePhoto(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('photoId') photoId: string,
  ): Promise<{ ok: true }> {
    await this.photos.deletePhoto(user, id, photoId);
    return { ok: true };
  }
}

function isFileSizeError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: string }).code;
  return code === 'FST_REQ_FILE_TOO_LARGE' || code === 'FST_FILES_LIMIT';
}
