import { describe, expect, it, vi } from 'vitest';

import { AvatarService } from '../../src/modules/users/avatar/avatar.service.js';

interface Stubs {
  envOverrides?: Partial<{ AVATAR_MAX_BYTES: number; AVATAR_PRESIGN_TTL_SECONDS: number }>;
  head?: () => Promise<{ ContentLength: number; ContentType: string } | null>;
  presignReturn?: { uploadUrl: string; fileKey: string; expiresAt: string };
  oldAvatar?: string | null;
}

function makeService(stubs: Stubs = {}): AvatarService {
  const env = {
    AVATAR_MAX_BYTES: 2 * 1024 * 1024,
    AVATAR_PRESIGN_TTL_SECONDS: 300,
    S3_ENDPOINT: 'http://s3',
    S3_BUCKET: 'b',
    S3_FORCE_PATH_STYLE: true,
    S3_PUBLIC_BASE_URL: undefined,
    ...(stubs.envOverrides ?? {}),
  } as never;
  const prisma = {
    user: {
      findUnique: vi.fn(async () => ({ avatarUrl: stubs.oldAvatar ?? null })),
      update: vi.fn(async () => ({})),
    },
  } as never;
  const s3 = {
    presignPut: vi.fn(
      async () =>
        stubs.presignReturn ?? {
          uploadUrl: 'http://signed/url',
          fileKey: 'k',
          expiresAt: new Date().toISOString(),
        },
    ),
    head: vi.fn(stubs.head ?? (async () => ({ ContentLength: 1024, ContentType: 'image/jpeg' }))),
    delete: vi.fn(async () => undefined),
  } as never;
  const queues = {
    registerInlineProcessor: vi.fn(),
    get: vi.fn(() => ({ add: vi.fn(async () => undefined) })),
  } as never;
  return new AvatarService(env, prisma, s3, queues);
}

describe('AvatarService', () => {
  it('createUploadUrl: отказ при недопустимом content-type', async () => {
    const svc = makeService();
    await expect(svc.createUploadUrl('u1', 'image/heic', 1000)).rejects.toMatchObject({
      response: { code: 'avatar_bad_content_type' },
    });
  });

  it('createUploadUrl: отказ при превышении размера', async () => {
    const svc = makeService();
    await expect(svc.createUploadUrl('u1', 'image/jpeg', 9_999_999)).rejects.toMatchObject({
      response: { code: 'avatar_too_large' },
    });
  });

  it('createUploadUrl: формат ключа users/{userId}/avatar/{ulid}.{ext}', async () => {
    const svc = makeService();
    const r = await svc.createUploadUrl('u1', 'image/png', 1024);
    expect(r.fileKey).toMatch(/^users\/u1\/avatar\/[A-Z0-9]{26}\.png$/);
  });

  it('confirmUpload: отказывает если fileKey принадлежит другому юзеру', async () => {
    const svc = makeService();
    await expect(svc.confirmUpload('u1', 'users/u2/avatar/x.jpg')).rejects.toMatchObject({
      response: { code: 'avatar_foreign_key' },
    });
  });

  it('confirmUpload: отказ если файл не загружен в S3', async () => {
    const svc = makeService({ head: async () => null });
    await expect(
      svc.confirmUpload('u1', 'users/u1/avatar/01HZ.jpg'),
    ).rejects.toMatchObject({
      response: { code: 'avatar_not_uploaded' },
    });
  });

  it('confirmUpload: успех — возвращает avatarUrl', async () => {
    const svc = makeService();
    const r = await svc.confirmUpload('u1', 'users/u1/avatar/01HZ.jpg');
    expect(r.avatarUrl).toBe('http://s3/b/users/u1/avatar/01HZ.jpg');
  });
});
