import { QUEUES, type AvatarCleanupJobData } from '@avto05/types';
import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ulid } from 'ulid';

import { BadRequest, NotFound } from '../../../common/exceptions/http-problem.js';
import { QueueRegistry } from '../../../common/queue/queue.module.js';
import { ENV } from '../../../config/config.module.js';
import type { AppEnv } from '../../../config/env.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { S3Service } from '../../storage/s3.service.js';
import { publicUrlFromKey } from '../users.dto.js';

const ALLOWED_CT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export interface UploadUrlResult {
  uploadUrl: string;
  fileKey: string;
  expiresAt: string;
}

@Injectable()
export class AvatarService implements OnModuleInit {
  private readonly logger = new Logger(AvatarService.name);

  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
    private readonly queues: QueueRegistry,
  ) {}

  onModuleInit(): void {
    // Inline-режим (WORKER_INLINE=1) — пока в apps/worker нет процессора
    // avatar.cleanup. После мерджа фазы 1 удалить эту регистрацию: cleanup
    // подбирает worker по job-имени из @avto05/types.QUEUES.avatarCleanup.
    this.queues.registerInlineProcessor(QUEUES.avatarCleanup, async (job) => {
      const { fileKey } = job.data as AvatarCleanupJobData;
      const head = await this.s3.head(fileKey);
      if (head) {
        await this.s3.delete(fileKey);
        this.logger.log(`avatar cleanup ok key=${fileKey}`);
      }
    });
  }

  async createUploadUrl(
    userId: string,
    contentType: string,
    contentLength: number,
  ): Promise<UploadUrlResult> {
    const ext = ALLOWED_CT[contentType.toLowerCase()];
    if (!ext) {
      throw BadRequest('Поддерживаются только image/jpeg, image/png, image/webp.', {
        code: 'avatar_bad_content_type',
      });
    }
    if (contentLength <= 0) {
      throw BadRequest('Не указан размер файла (Content-Length).', {
        code: 'avatar_bad_content_length',
      });
    }
    if (contentLength > this.env.AVATAR_MAX_BYTES) {
      throw BadRequest(`Размер аватара превышает ${this.env.AVATAR_MAX_BYTES} байт.`, {
        code: 'avatar_too_large',
      });
    }
    const fileKey = `users/${userId}/avatar/${ulid()}.${ext}`;
    const presigned = await this.s3.presignPut({
      key: fileKey,
      contentType,
      contentLength,
      expiresInSeconds: this.env.AVATAR_PRESIGN_TTL_SECONDS,
    });
    return {
      uploadUrl: presigned.uploadUrl,
      fileKey,
      expiresAt: presigned.expiresAt,
    };
  }

  async confirmUpload(userId: string, fileKey: string): Promise<{ avatarUrl: string }> {
    if (!fileKey.startsWith(`users/${userId}/avatar/`)) {
      throw BadRequest('Чужой fileKey.', { code: 'avatar_foreign_key' });
    }
    const head = await this.s3.head(fileKey);
    if (!head) {
      throw NotFound('Файл не найден в S3 — повторите загрузку.', { code: 'avatar_not_uploaded' });
    }
    const headContentType = (head.ContentType ?? 'application/octet-stream').toLowerCase();
    const headContentLength = Number(head.ContentLength ?? 0);
    if (!Object.keys(ALLOWED_CT).includes(headContentType)) {
      throw BadRequest('Загруженный объект имеет недопустимый Content-Type.', {
        code: 'avatar_bad_content_type',
      });
    }
    if (headContentLength > this.env.AVATAR_MAX_BYTES) {
      throw BadRequest(`Размер аватара превышает ${this.env.AVATAR_MAX_BYTES} байт.`, {
        code: 'avatar_too_large',
      });
    }

    const oldKey = await this.swapAvatarKey(userId, fileKey);
    if (oldKey && oldKey !== fileKey && !/^https?:\/\//i.test(oldKey)) {
      await this.queues.get(QUEUES.avatarCleanup).add(
        'cleanup',
        { fileKey: oldKey } satisfies AvatarCleanupJobData,
        { jobId: `avatar-cleanup-${oldKey}` },
      );
    }
    return { avatarUrl: publicUrlFromKey(this.env, fileKey) };
  }

  // Подмена avatarUrl: возвращает прежнее значение для очистки. Выполняется
  // двумя запросами без транзакции — гонка между двумя одновременными
  // confirm одного юзера в худшем случае оставляет orphan, что приемлемо.
  private async swapAvatarKey(userId: string, newKey: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarUrl: true },
    });
    if (!user) throw NotFound('Пользователь не найден.', { code: 'user_not_found' });
    await this.prisma.user.update({ where: { id: userId }, data: { avatarUrl: newKey } });
    return user.avatarUrl;
  }
}
