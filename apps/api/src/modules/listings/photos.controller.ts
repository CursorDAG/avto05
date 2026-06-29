import {
  ConfirmPhotoRequest,
  PhotoUploadUrlRequest,
  ReorderPhotosRequest,
} from '@avto05/validators';
import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { z } from 'zod';

import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator.js';
import { zodPipe } from '../../common/pipes/zod-validation.pipe.js';

import { ListingPhotosService } from './photos.service.js';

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
  @Throttle({ default: { limit: 60, ttl: 60 * 60 * 1000 } })
  async presign(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(PresignPipe) body: PresignBody,
  ) {
    return this.photos.presignUpload(user, id, body);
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
