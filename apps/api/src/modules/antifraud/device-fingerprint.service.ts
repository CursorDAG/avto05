// [track-K] DeviceFingerprintService: трекает FP пользователя, детектирует
// мульти-аккаунты (один FP — несколько userId).

import { createHash } from 'node:crypto';

import { Injectable, Logger } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

import { maskHash, maskIp } from './masking.js';

export const DEVICE_FINGERPRINT_HEADER = 'x-device-fingerprint';
const MIN_FP_LEN = 8;
const MAX_FP_LEN = 256;

@Injectable()
export class DeviceFingerprintService {
  private readonly logger = new Logger(DeviceFingerprintService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Нормализует raw fingerprint от клиента (свободная строка) в стабильный hex.
   * Если значение слишком короткое или длинное — игнорируется.
   */
  normalize(raw: string | undefined): string | null {
    if (!raw) return null;
    const trimmed = raw.trim();
    if (trimmed.length < MIN_FP_LEN || trimmed.length > MAX_FP_LEN) return null;
    return createHash('sha256').update(trimmed).digest('hex');
  }

  /**
   * Регистрирует появление FP у юзера: создаёт запись или обновляет lastSeen.
   * Идемпотентно (upsert по unique [userId, hash]).
   */
  async track(params: {
    userId: string;
    rawFingerprint: string | undefined;
    ip: string;
  }): Promise<void> {
    const hash = this.normalize(params.rawFingerprint);
    if (!hash) return;
    const now = new Date();
    await this.prisma.deviceFingerprint.upsert({
      where: { userId_hash: { userId: params.userId, hash } },
      update: { lastSeenAt: now, ipLast: params.ip },
      create: {
        userId: params.userId,
        hash,
        firstSeenAt: now,
        lastSeenAt: now,
        ipFirst: params.ip,
        ipLast: params.ip,
      },
    });
    this.logger.debug(
      { userId: params.userId, fp: maskHash(hash), ip: maskIp(params.ip) },
      'fingerprint tracked',
    );
  }

  /**
   * Возвращает список userId, кто ещё ассоциирован с этим FP, кроме самого юзера.
   * Используется для детекта MULTI_ACCOUNT.
   */
  async findOtherUsersByFingerprint(params: {
    fingerprintHash: string;
    excludeUserId: string;
  }): Promise<string[]> {
    const rows = await this.prisma.deviceFingerprint.findMany({
      where: {
        hash: params.fingerprintHash,
        userId: { not: params.excludeUserId },
      },
      select: { userId: true },
      distinct: ['userId'],
      take: 50,
    });
    return rows.map((r) => r.userId);
  }
}
