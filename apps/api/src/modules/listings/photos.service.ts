import { Prisma, type ListingPhoto } from '@avto05/db';
import { QUEUES, type ListingImageJobData, type PhotoBlurJobData } from '@avto05/types';
import type {
  ConfirmPhotoRequest as ConfirmPhotoRequestSchema,
  PhotoUploadUrlResponse as PhotoUploadUrlResponseSchema,
  ReorderPhotosRequest as ReorderPhotosRequestSchema,
} from '@avto05/validators';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import { ulid } from 'ulid';
import type { z } from 'zod';

import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { REDIS } from '../../common/redis/redis.module.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { S3Service } from '../storage/s3.service.js';

import { ListingHistoryService } from './history.service.js';
import { mapPhoto, type ListingPhotoDto } from './listings.mapper.js';

type ConfirmPhotoInput = z.infer<typeof ConfirmPhotoRequestSchema>;
type ReorderPhotosInput = z.infer<typeof ReorderPhotosRequestSchema>;
type PresignResponse = z.infer<typeof PhotoUploadUrlResponseSchema>;

interface PresignRequestInput {
  contentType: string;
  contentLength: number;
}

const ALLOWED_MIME = new Map<string, string>([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['image/heic', 'heic'],
  ['image/heif', 'heif'],
]);

const STAFF_ROLES = new Set(['MODERATOR', 'ADMIN', 'SUPERADMIN']);
const MAX_PHOTOS_PER_LISTING = 30;

@Injectable()
export class ListingPhotosService {
  private readonly imageQueue: Queue<ListingImageJobData>;
  private readonly blurQueue: Queue<PhotoBlurJobData>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
    private readonly history: ListingHistoryService,
    @Inject(REDIS) redis: Redis,
    @Inject(ENV) private readonly env: AppEnv,
  ) {
    this.imageQueue = new Queue<ListingImageJobData>(QUEUES.listingImage, {
      connection: redis,
    });
    this.blurQueue = new Queue<PhotoBlurJobData>(QUEUES.photoBlur, {
      connection: redis,
    });
  }

  async presignUpload(
    user: AuthenticatedUser,
    listingIdOrShortId: string,
    input: PresignRequestInput,
  ): Promise<PresignResponse> {
    const ext = ALLOWED_MIME.get(input.contentType.toLowerCase());
    if (!ext) {
      throw new BadRequestException(
        `Unsupported content-type: ${input.contentType}. Allowed: ${[...ALLOWED_MIME.keys()].join(', ')}`,
      );
    }
    if (input.contentLength <= 0 || input.contentLength > this.env.LISTING_PHOTO_MAX_BYTES) {
      throw new BadRequestException(
        `contentLength must be between 1 and ${this.env.LISTING_PHOTO_MAX_BYTES} bytes.`,
      );
    }

    const listing = await this.findOwnedListingOrThrow(user, listingIdOrShortId);

    const photoCount = await this.prisma.listingPhoto.count({
      where: { listingId: listing.id },
    });
    if (photoCount >= MAX_PHOTOS_PER_LISTING) {
      throw new ConflictException(
        `Listing already has the maximum of ${MAX_PHOTOS_PER_LISTING} photos.`,
      );
    }

    const fileKey = `listings/${listing.id}/photos/${ulid().toLowerCase()}.${ext}`;
    return this.s3.presignPut({
      key: fileKey,
      contentType: input.contentType,
      contentLength: input.contentLength,
    });
  }

  // Прямая загрузка через API (multipart). Нужна форме объявления: браузер
  // не может ходить на внутренний minio:9000 по presigned URL.
  async upload(
    user: AuthenticatedUser,
    listingIdOrShortId: string,
    input: { buffer: Buffer; contentType: string },
  ): Promise<{ id: string }> {
    const ext = ALLOWED_MIME.get(input.contentType.toLowerCase());
    if (!ext) {
      throw new BadRequestException(
        `Unsupported content-type: ${input.contentType}. Allowed: ${[...ALLOWED_MIME.keys()].join(', ')}`,
      );
    }
    if (input.buffer.length <= 0 || input.buffer.length > this.env.LISTING_PHOTO_MAX_BYTES) {
      throw new BadRequestException(
        `Photo size must be between 1 and ${this.env.LISTING_PHOTO_MAX_BYTES} bytes.`,
      );
    }

    const listing = await this.findOwnedListingOrThrow(user, listingIdOrShortId);
    const photoCount = await this.prisma.listingPhoto.count({
      where: { listingId: listing.id },
    });
    if (photoCount >= MAX_PHOTOS_PER_LISTING) {
      throw new ConflictException(
        `Listing already has the maximum of ${MAX_PHOTOS_PER_LISTING} photos.`,
      );
    }

    const fileKey = `listings/${listing.id}/photos/${ulid().toLowerCase()}.${ext}`;
    await this.s3.putObject({
      key: fileKey,
      body: input.buffer,
      contentType: input.contentType.toLowerCase(),
    });

    return this.confirm(user, listing.id, {
      fileKey,
      sortOrder: photoCount,
    });
  }

  async confirm(
    user: AuthenticatedUser,
    listingIdOrShortId: string,
    input: ConfirmPhotoInput,
  ): Promise<{ id: string }> {
    const listing = await this.findOwnedListingOrThrow(user, listingIdOrShortId);

    if (!input.fileKey.startsWith(`listings/${listing.id}/photos/`)) {
      throw new BadRequestException('fileKey does not match this listing');
    }

    const head = await this.s3.head(input.fileKey);
    if (!head) {
      throw new BadRequestException('Uploaded object not found in storage');
    }
    const size = Number(head.ContentLength ?? 0);
    if (size <= 0 || size > this.env.LISTING_PHOTO_MAX_BYTES) {
      await this.s3.delete(input.fileKey);
      throw new BadRequestException(
        `Uploaded object size ${size} exceeds limit of ${this.env.LISTING_PHOTO_MAX_BYTES} bytes`,
      );
    }
    const ct = (head.ContentType ?? '').toLowerCase();
    if (!ALLOWED_MIME.has(ct)) {
      await this.s3.delete(input.fileKey);
      throw new BadRequestException(`Uploaded object has invalid content-type: ${ct}`);
    }

    const existingByKey = await this.prisma.listingPhoto.findFirst({
      where: { listingId: listing.id, url: this.s3.publicUrl(input.fileKey) },
      select: { id: true },
    });
    if (existingByKey) {
      throw new ConflictException('This file is already attached to the listing');
    }

    const photoCount = await this.prisma.listingPhoto.count({
      where: { listingId: listing.id },
    });
    if (photoCount >= MAX_PHOTOS_PER_LISTING) {
      await this.s3.delete(input.fileKey);
      throw new ConflictException(
        `Listing already has the maximum of ${MAX_PHOTOS_PER_LISTING} photos.`,
      );
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const photo = await tx.listingPhoto.create({
        data: {
          listingId: listing.id,
          url: this.s3.publicUrl(input.fileKey),
          thumbUrl: this.s3.publicUrl(input.fileKey),
          width: 0,
          height: 0,
          sortOrder: input.sortOrder,
          pHash: '',
          exifStripped: false,
        },
      });
      await this.history.record(
        {
          listingId: listing.id,
          actorId: user.id,
          actorRole: user.role,
          action: 'UPDATED',
          fromState: { fields: ['photos'] },
          toState: { addedPhotoId: photo.id },
        },
        tx,
      );
      return photo;
    });

    await this.imageQueue.add(
      'process',
      {
        listingId: listing.id,
        photoId: created.id,
        fileKey: input.fileKey,
        authorId: user.id,
      },
      {
        jobId: `${created.id}-initial`,
        attempts: 5,
        backoff: { type: 'exponential', delay: 5_000 },
        removeOnComplete: { age: 3600 },
        removeOnFail: { age: 7 * 24 * 3600 },
      },
    );

    // [track-O4] Параллельно диспатчим blur: он независим от variants
    // pipeline и работает с оригиналом из S3.
    await this.blurQueue.add(
      'blur',
      {
        listingId: listing.id,
        photoId: created.id,
        fileKey: input.fileKey,
      },
      {
        jobId: `${created.id}-blur`,
        attempts: 3,
        backoff: { type: 'exponential', delay: 10_000 },
        removeOnComplete: { age: 3600 },
        removeOnFail: { age: 7 * 24 * 3600 },
      },
    );

    return { id: created.id };
  }

  async reorder(
    user: AuthenticatedUser,
    listingIdOrShortId: string,
    input: ReorderPhotosInput,
  ): Promise<void> {
    const listing = await this.findOwnedListingOrThrow(user, listingIdOrShortId);

    const photos = await this.prisma.listingPhoto.findMany({
      where: { listingId: listing.id },
      select: { id: true },
    });
    const ownedIds = new Set(photos.map((p) => p.id));
    const requestedIds = new Set(input.orderedIds);

    const missingFromRequest = [...ownedIds].filter((id) => !requestedIds.has(id));
    const unknownInRequest = input.orderedIds.filter((id) => !ownedIds.has(id));
    const hasDuplicates = input.orderedIds.length !== requestedIds.size;

    if (hasDuplicates || unknownInRequest.length > 0 || missingFromRequest.length > 0) {
      throw new HttpException(
        {
          type: 'urn:avto05:listing:photo-mismatch',
          title: 'Photo set mismatch',
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'listing.photo.mismatch',
          detail: 'orderedIds must contain every photo id of this listing exactly once.',
          unknownPhotoIds: unknownInRequest,
          missingPhotoIds: missingFromRequest,
          duplicates: hasDuplicates,
        },
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    await this.prisma.$transaction(
      input.orderedIds.map((id, index) =>
        this.prisma.listingPhoto.update({
          where: { id },
          data: { sortOrder: index },
        }),
      ),
    );
  }

  async deletePhoto(
    user: AuthenticatedUser,
    listingIdOrShortId: string,
    photoId: string,
  ): Promise<void> {
    const listing = await this.findOwnedListingOrThrow(user, listingIdOrShortId);
    const photo = await this.prisma.listingPhoto.findUnique({
      where: { id: photoId },
      select: { id: true, listingId: true, url: true, blurredPlateUrl: true },
    });
    if (!photo || photo.listingId !== listing.id) {
      throw new NotFoundException('Photo not found');
    }

    const fileKey = this.urlToKey(photo.url);

    await this.prisma.$transaction(async (tx) => {
      await tx.listingPhoto.delete({ where: { id: photo.id } });
      await this.history.record(
        {
          listingId: listing.id,
          actorId: user.id,
          actorRole: user.role,
          action: 'UPDATED',
          fromState: { fields: ['photos'] },
          toState: { removedPhotoId: photo.id },
        },
        tx,
      );
    });

    if (fileKey) {
      try {
        await this.s3.delete(fileKey);
      } catch {
        // best-effort: оставим орфан в S3 — фоновая GC соберёт.
      }
    }
  }

  // ---- internal ----

  private async findOwnedListingOrThrow(
    user: AuthenticatedUser,
    idOrShortId: string,
  ): Promise<{ id: string }> {
    const where: Prisma.ListingWhereInput = {
      OR: [{ id: idOrShortId }, { shortId: idOrShortId }],
    };

    const listing = await this.prisma.listing.findFirst({
      where,
      select: { id: true, authorId: true, deletedAt: true },
    });
    if (!listing || listing.deletedAt) {
      throw new NotFoundException('Listing not found');
    }
    const isOwner = listing.authorId === user.id;
    const isStaff = STAFF_ROLES.has(user.role);
    if (!isOwner && !isStaff) {
      throw new ForbiddenException('You are not allowed to modify this listing');
    }
    return { id: listing.id };
  }

  private urlToKey(url: string): string | null {
    const base = this.s3.publicUrl('').replace(/\/+$/, '');
    if (url.startsWith(base + '/')) {
      return url.slice(base.length + 1);
    }
    return null;
  }
}

export function listingPhotoToDto(photo: ListingPhoto): ListingPhotoDto {
  return mapPhoto(photo);
}
