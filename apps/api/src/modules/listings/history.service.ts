import { Prisma, type UserRole } from '@avto05/db';
import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

export type HistoryAction =
  | 'CREATED'
  | 'UPDATED'
  | 'PRICE_CHANGED'
  | 'SUBMITTED'
  | 'AUTO_APPROVED'
  | 'NEEDS_HUMAN'
  | 'PUBLISHED'
  | 'REJECTED'
  | 'NEEDS_EDIT'
  | 'ARCHIVED'
  | 'UNARCHIVED'
  | 'SOLD'
  | 'EXPIRED'
  | 'REPORTED'
  | 'SOFT_DELETED';

export interface HistoryEntry {
  listingId: string;
  actorId?: string | null;
  actorRole?: UserRole | null;
  action: HistoryAction;
  fromState?: Prisma.InputJsonValue | null;
  toState: Prisma.InputJsonValue;
  reason?: string | null;
}

@Injectable()
export class ListingHistoryService {
  constructor(private readonly prisma: PrismaService) {}

  async record(
    entry: HistoryEntry,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const client: Prisma.TransactionClient | PrismaService = tx ?? this.prisma;
    await client.listingHistory.create({
      data: {
        listingId: entry.listingId,
        actorId: entry.actorId ?? null,
        actorRole: entry.actorRole ?? null,
        action: entry.action,
        fromState: entry.fromState ?? Prisma.JsonNull,
        toState: entry.toState,
        reason: entry.reason ?? null,
      },
    });
  }
}
