// [track-K] Admin Blacklist service.
// Cursor-пагинация по createdAt (DESC) + id-tiebreak — стабильна на дубликатах.

import type { BlacklistEntryDto, BlacklistListResponse } from '@avto05/validators';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';

import { BlacklistService } from '../../antifraud/blacklist.service.js';
import { maskBlacklistValue } from '../../antifraud/masking.js';
import { PrismaService } from '../../prisma/prisma.service.js';

interface ListInput {
  type?: 'PHONE' | 'EMAIL' | 'IP';
  search?: string;
  cursor?: string;
  limit: number;
}

interface CreateInput {
  type: 'PHONE' | 'EMAIL' | 'IP';
  value: string;
  reason: string;
  expiresAt?: string;
}

@Injectable()
export class AdminBlacklistService {
  private readonly logger = new Logger(AdminBlacklistService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly blacklist: BlacklistService,
  ) {}

  async list(input: ListInput): Promise<BlacklistListResponse> {
    const limit = Math.min(input.limit ?? 20, 100);
    const cursor = input.cursor ? this.decodeCursor(input.cursor) : null;

    const rows = await this.prisma.blacklistEntry.findMany({
      where: {
        ...(input.type ? { type: input.type } : {}),
        ...(input.search
          ? {
              OR: [
                { value: { contains: input.search, mode: 'insensitive' as const } },
                { reason: { contains: input.search, mode: 'insensitive' as const } },
              ],
            }
          : {}),
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                { createdAt: cursor.createdAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor =
      hasMore && items.length > 0
        ? this.encodeCursor({
            createdAt: items[items.length - 1]!.createdAt,
            id: items[items.length - 1]!.id,
          })
        : null;

    return {
      items: items.map((r) => this.toDto(r)),
      page: { nextCursor, limit },
    };
  }

  async create(actorId: string, input: CreateInput): Promise<{ id: string }> {
    const normalized = this.blacklist.normalize(input.type, input.value);
    try {
      const created = await this.prisma.blacklistEntry.create({
        data: {
          type: input.type,
          value: normalized,
          reason: input.reason,
          addedById: actorId,
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        },
        select: { id: true },
      });
      this.logger.log(
        {
          actorId,
          type: input.type,
          // [track-K] AGENT_GUIDE 12: маскируем PII в логах.
          value: maskBlacklistValue(input.type, normalized),
        },
        'blacklist entry created',
      );
      return { id: created.id };
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') {
        throw new ConflictException({
          type: 'urn:avto05:antifraud:blacklist-duplicate',
          title: 'Blacklist entry already exists',
          status: 409,
          detail: `Запись для type=${input.type} уже существует.`,
        });
      }
      throw err;
    }
  }

  async remove(id: string): Promise<void> {
    const existing = await this.prisma.blacklistEntry.findUnique({
      where: { id },
      select: { id: true, type: true, value: true },
    });
    if (!existing) {
      throw new NotFoundException('Blacklist entry not found');
    }
    await this.prisma.blacklistEntry.delete({ where: { id } });
    this.logger.log(
      {
        id,
        type: existing.type,
        value: maskBlacklistValue(existing.type as 'PHONE' | 'EMAIL' | 'IP', existing.value),
      },
      'blacklist entry removed',
    );
  }

  private toDto(r: {
    id: string;
    type: string;
    value: string;
    reason: string;
    addedById: string;
    createdAt: Date;
    expiresAt: Date | null;
  }): BlacklistEntryDto {
    return {
      id: r.id,
      type: r.type as 'PHONE' | 'EMAIL' | 'IP',
      value: r.value,
      reason: r.reason,
      addedById: r.addedById,
      createdAt: r.createdAt.toISOString(),
      expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
    };
  }

  private encodeCursor(c: { createdAt: Date; id: string }): string {
    return Buffer.from(JSON.stringify({ t: c.createdAt.toISOString(), i: c.id })).toString(
      'base64url',
    );
  }

  private decodeCursor(raw: string): { createdAt: Date; id: string } | null {
    try {
      const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as {
        t?: string;
        i?: string;
      };
      if (!parsed.t || !parsed.i) return null;
      return { createdAt: new Date(parsed.t), id: parsed.i };
    } catch {
      return null;
    }
  }
}
