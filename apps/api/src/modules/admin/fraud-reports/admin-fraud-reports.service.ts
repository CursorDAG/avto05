// [track-K] Admin Fraud Reports service.

import type { FraudReportDto, FraudReportListResponse } from '@avto05/validators';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service.js';

interface ListInput {
  status?: 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED';
  type?:
    | 'PHOTO_DUPLICATE'
    | 'TEXT_DUPLICATE'
    | 'MULTI_ACCOUNT'
    | 'BLACKLIST_HIT'
    | 'HIGH_SCORE';
  cursor?: string;
  limit: number;
}

@Injectable()
export class AdminFraudReportsService {
  private readonly logger = new Logger(AdminFraudReportsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async list(input: ListInput): Promise<FraudReportListResponse> {
    const limit = Math.min(input.limit ?? 20, 100);
    const cursor = input.cursor ? this.decodeCursor(input.cursor) : null;
    const rows = await this.prisma.fraudReport.findMany({
      where: {
        ...(input.status ? { status: input.status } : {}),
        ...(input.type ? { type: input.type } : {}),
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

  async resolve(
    actorId: string,
    id: string,
    status: 'RESOLVED' | 'DISMISSED',
    note?: string,
  ): Promise<void> {
    const existing = await this.prisma.fraudReport.findUnique({
      where: { id },
      select: { id: true, status: true, payload: true },
    });
    if (!existing) {
      throw new NotFoundException('Fraud report not found');
    }
    const prevPayload = (existing.payload ?? {}) as Record<string, unknown>;
    const payload = {
      ...prevPayload,
      resolution: { status, note: note ?? null, by: actorId, at: new Date().toISOString() },
    };
    await this.prisma.fraudReport.update({
      where: { id },
      data: {
        status,
        resolvedAt: new Date(),
        payload,
      },
    });
    this.logger.log({ actorId, id, status }, 'fraud report resolved');
  }

  private toDto(r: {
    id: string;
    type: string;
    severity: string;
    payload: unknown;
    listingId: string | null;
    userId: string | null;
    status: string;
    createdAt: Date;
    resolvedAt: Date | null;
  }): FraudReportDto {
    return {
      id: r.id,
      type: r.type as FraudReportDto['type'],
      severity: r.severity as FraudReportDto['severity'],
      payload: (r.payload ?? {}) as Record<string, unknown>,
      listingId: r.listingId,
      userId: r.userId,
      status: r.status as FraudReportDto['status'],
      createdAt: r.createdAt.toISOString(),
      resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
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
