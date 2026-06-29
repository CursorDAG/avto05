// [track-K] FraudReportService: создание отчётов с идемпотентным dedupe-key
// (через уникальный ключ payload.dedupeKey + type, если задан).

import type { Prisma } from '@avto05/db';
import { Injectable, Logger } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

export type FraudReportType =
  | 'PHOTO_DUPLICATE'
  | 'TEXT_DUPLICATE'
  | 'MULTI_ACCOUNT'
  | 'BLACKLIST_HIT'
  | 'HIGH_SCORE';

export type FraudReportSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface CreateFraudReportInput {
  type: FraudReportType;
  severity?: FraudReportSeverity;
  payload: Record<string, unknown>;
  listingId?: string | null;
  userId?: string | null;
  /** Стабильный ключ для дедупа повторных отчётов. */
  dedupeKey?: string;
}

@Injectable()
export class FraudReportService {
  private readonly logger = new Logger(FraudReportService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateFraudReportInput): Promise<{ id: string; deduped: boolean }> {
    if (input.dedupeKey) {
      const existing = await this.prisma.fraudReport.findFirst({
        where: {
          type: input.type,
          status: { in: ['OPEN', 'IN_REVIEW'] },
          payload: { path: ['dedupeKey'], equals: input.dedupeKey },
        },
        select: { id: true },
      });
      if (existing) {
        this.logger.debug(
          { type: input.type, dedupeKey: input.dedupeKey, existingId: existing.id },
          'fraud report deduped',
        );
        return { id: existing.id, deduped: true };
      }
    }

    const payload = {
      ...input.payload,
      ...(input.dedupeKey ? { dedupeKey: input.dedupeKey } : {}),
    } as Prisma.InputJsonValue;

    const created = await this.prisma.fraudReport.create({
      data: {
        type: input.type,
        severity: input.severity ?? 'MEDIUM',
        payload,
        listingId: input.listingId ?? null,
        userId: input.userId ?? null,
      },
      select: { id: true },
    });
    this.logger.log(
      { type: input.type, severity: input.severity ?? 'MEDIUM', id: created.id },
      'fraud report created',
    );
    return { id: created.id, deduped: false };
  }
}
