// [phase-2.5 #1] AdminConfigService: runtime key-value стор для модерации/антифрода.
// In-memory cache на 60s per-key, инвалидация на set. ENV-источник правды
// сохраняется как initial-default — get<T>(key, defaultValue) вернёт fallback,
// если запись отсутствует.

import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service.js';

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

const CACHE_TTL_MS = 60 * 1000;

export interface AdminConfigEntryDto {
  key: string;
  value: unknown;
  description: string | null;
  updatedById: string | null;
  updatedAt: string;
}

@Injectable()
export class AdminConfigService {
  private readonly logger = new Logger(AdminConfigService.name);
  private readonly cache = new Map<string, CacheEntry>();

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async get<T>(key: string, defaultValue: T): Promise<T> {
    const cached = this.cache.get(key);
    const now = Date.now();
    if (cached && cached.expiresAt > now) {
      return cached.value as T;
    }
    const row = await this.prisma.adminConfig.findUnique({
      where: { key },
      select: { value: true },
    });
    const value = (row?.value as T | undefined) ?? defaultValue;
    this.cache.set(key, { value, expiresAt: now + CACHE_TTL_MS });
    return value;
  }

  async set(key: string, value: unknown, updatedById: string | null): Promise<void> {
    await this.prisma.adminConfig.upsert({
      where: { key },
      create: {
        key,
        value: value as Prisma.InputJsonValue,
        updatedById,
      },
      update: {
        value: value as Prisma.InputJsonValue,
        updatedById,
      },
    });
    this.cache.delete(key);
    this.logger.log(`admin-config set: ${key} by ${updatedById ?? 'system'}`);
  }

  async getAll(): Promise<AdminConfigEntryDto[]> {
    const rows = await this.prisma.adminConfig.findMany({
      orderBy: { key: 'asc' },
    });
    return rows.map((r) => ({
      key: r.key,
      value: r.value,
      description: r.description,
      updatedById: r.updatedById,
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  invalidate(key?: string): void {
    if (key) this.cache.delete(key);
    else this.cache.clear();
  }
}
