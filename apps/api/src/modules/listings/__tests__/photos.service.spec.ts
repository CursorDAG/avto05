import { BadRequestException, ConflictException, HttpException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthenticatedUser } from '../../../common/decorators/current-user.decorator.js';
import type { AppEnv } from '../../../config/env.js';
import { ListingPhotosService } from '../photos.service.js';

vi.mock('bullmq', () => ({
  Queue: class {
    add = vi.fn().mockResolvedValue(undefined);
  },
}));

interface PrismaMock {
  listing: { findFirst: ReturnType<typeof vi.fn> };
  listingPhoto: {
    count: ReturnType<typeof vi.fn>;
    findFirst: ReturnType<typeof vi.fn>;
    findMany: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  $transaction: ReturnType<typeof vi.fn>;
}

interface S3Mock {
  presignPut: ReturnType<typeof vi.fn>;
  head: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
  publicUrl: ReturnType<typeof vi.fn>;
}

const env = {
  LISTING_PHOTO_MAX_BYTES: 10 * 1024 * 1024,
} as unknown as AppEnv;

const owner: AuthenticatedUser = {
  id: 'user-1',
  email: 'owner@example.com',
  role: 'USER',
} as AuthenticatedUser;

function buildService(): {
  service: ListingPhotosService;
  prisma: PrismaMock;
  s3: S3Mock;
  redis: { duplicate: () => unknown };
  history: { record: ReturnType<typeof vi.fn> };
} {
  const prisma: PrismaMock = {
    listing: {
      findFirst: vi.fn().mockResolvedValue({
        id: 'listing-1',
        authorId: owner.id,
        deletedAt: null,
      }),
    },
    listingPhoto: {
      count: vi.fn().mockResolvedValue(0),
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn(),
      delete: vi.fn(),
      update: vi.fn(),
    },
    $transaction: vi.fn(async (fn: unknown) => {
      if (typeof fn === 'function') {
        return (fn as (tx: unknown) => Promise<unknown>)({
          listingPhoto: prisma.listingPhoto,
          listingHistory: { create: vi.fn() },
        });
      }
      return fn;
    }),
  };
  const s3: S3Mock = {
    presignPut: vi.fn().mockResolvedValue({
      uploadUrl: 'http://minio.local/upload',
      fileKey: 'k',
      expiresAt: new Date().toISOString(),
    }),
    head: vi.fn(),
    delete: vi.fn().mockResolvedValue(undefined),
    publicUrl: vi.fn((key: string) => `http://minio.local/avto05-media/${key}`),
  };
  const history = { record: vi.fn() };
  const redis = { duplicate: () => ({}) };

  const service = new ListingPhotosService(
    prisma as never,
    s3 as never,
    history as never,
    redis as never,
    env,
  );
  return { service, prisma, s3, redis, history };
}

describe('ListingPhotosService.presignUpload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(() => {
    vi.resetModules();
  });

  it('rejects unsupported content-type', async () => {
    const { service } = buildService();
    await expect(
      service.presignUpload(owner, 'listing-1', {
        contentType: 'image/gif',
        contentLength: 1024,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects oversized files', async () => {
    const { service } = buildService();
    await expect(
      service.presignUpload(owner, 'listing-1', {
        contentType: 'image/jpeg',
        contentLength: env.LISTING_PHOTO_MAX_BYTES + 1,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects when listing already at max photos', async () => {
    const { service, prisma } = buildService();
    prisma.listingPhoto.count.mockResolvedValueOnce(30);
    await expect(
      service.presignUpload(owner, 'listing-1', {
        contentType: 'image/jpeg',
        contentLength: 1024,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('returns presigned PUT for valid input', async () => {
    const { service, s3 } = buildService();
    const out = await service.presignUpload(owner, 'listing-1', {
      contentType: 'image/jpeg',
      contentLength: 1024,
    });
    expect(s3.presignPut).toHaveBeenCalledTimes(1);
    expect(out.uploadUrl).toBe('http://minio.local/upload');
    const args = s3.presignPut.mock.calls[0]![0] as { key: string };
    expect(args.key).toMatch(/^listings\/listing-1\/photos\/.+\.jpg$/);
  });
});

describe('ListingPhotosService.confirm', () => {
  beforeEach(() => vi.clearAllMocks());

  it('rejects when uploaded object content-type does not match whitelist', async () => {
    const { service, s3 } = buildService();
    s3.head.mockResolvedValue({
      ContentLength: 1024,
      ContentType: 'application/octet-stream',
    });
    await expect(
      service.confirm(owner, 'listing-1', {
        fileKey: 'listings/listing-1/photos/abc.jpg',
        sortOrder: 0,
      } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(s3.delete).toHaveBeenCalledWith('listings/listing-1/photos/abc.jpg');
  });

  it('rejects when uploaded object size exceeds limit', async () => {
    const { service, s3 } = buildService();
    s3.head.mockResolvedValue({
      ContentLength: env.LISTING_PHOTO_MAX_BYTES + 1,
      ContentType: 'image/jpeg',
    });
    await expect(
      service.confirm(owner, 'listing-1', {
        fileKey: 'listings/listing-1/photos/abc.jpg',
        sortOrder: 0,
      } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(s3.delete).toHaveBeenCalledWith('listings/listing-1/photos/abc.jpg');
  });
});

describe('ListingPhotosService.reorder', () => {
  beforeEach(() => vi.clearAllMocks());

  it('throws 422 problem+json when ordered ids do not match listing photos', async () => {
    const { service, prisma } = buildService();
    prisma.listingPhoto.findMany.mockResolvedValueOnce([{ id: 'p1' }, { id: 'p2' }]);

    let caught: HttpException | undefined;
    try {
      await service.reorder(owner, 'listing-1', { orderedIds: ['p1', 'p3'] });
    } catch (err) {
      caught = err as HttpException;
    }
    expect(caught).toBeInstanceOf(HttpException);
    expect(caught?.getStatus()).toBe(422);
    const body = caught!.getResponse() as Record<string, unknown>;
    expect(body.type).toBe('urn:avto05:listing:photo-mismatch');
    expect(body.code).toBe('listing.photo.mismatch');
    expect(body.unknownPhotoIds).toEqual(['p3']);
    expect(body.missingPhotoIds).toEqual(['p2']);
  });

  it('detects duplicates in payload', async () => {
    const { service, prisma } = buildService();
    prisma.listingPhoto.findMany.mockResolvedValueOnce([{ id: 'p1' }, { id: 'p2' }]);
    let caught: HttpException | undefined;
    try {
      await service.reorder(owner, 'listing-1', { orderedIds: ['p1', 'p1'] });
    } catch (err) {
      caught = err as HttpException;
    }
    expect(caught?.getStatus()).toBe(422);
    const body = caught!.getResponse() as Record<string, unknown>;
    expect(body.duplicates).toBe(true);
  });
});
