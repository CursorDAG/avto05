import { BadRequestException, Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

export type CreditType = 'TOP' | 'URGENT';

@Injectable()
export class PromotionCreditsService {
  constructor(private readonly prisma: PrismaService) {}

  async balances(userId: string): Promise<Record<CreditType, number>> {
    const now = new Date();
    const rows = await this.prisma.promotionCredit.groupBy({
      by: ['type'],
      where: {
        userId,
        quantity: { gt: 0 },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      _sum: { quantity: true },
    });
    const result: Record<CreditType, number> = { TOP: 0, URGENT: 0 };
    for (const row of rows) {
      if (row.type === 'TOP' || row.type === 'URGENT') {
        result[row.type] = row._sum.quantity ?? 0;
      }
    }
    return result;
  }

  history(userId: string) {
    return this.prisma.promotionCredit.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
  }

  async grant(input: {
    userId: string;
    type: CreditType;
    quantity: number;
    note?: string;
    createdById?: string;
    source?: 'ADMIN_GRANT' | 'SIGNUP_BONUS';
  }) {
    const quantity = Math.trunc(input.quantity);
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 1000) {
      throw new BadRequestException('quantity должен быть от 1 до 1000');
    }
    return this.prisma.promotionCredit.create({
      data: {
        userId: input.userId,
        type: input.type,
        quantity,
        source: input.source ?? 'ADMIN_GRANT',
        note: input.note,
        createdById: input.createdById,
      },
    });
  }

  async revoke(input: { userId: string; type: CreditType; quantity: number }) {
    const quantity = Math.trunc(input.quantity);
    if (!Number.isFinite(quantity) || quantity < 1) {
      throw new BadRequestException('quantity должен быть положительным');
    }
    const rows = await this.prisma.promotionCredit.findMany({
      where: { userId: input.userId, type: input.type, quantity: { gt: 0 } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, quantity: true },
    });
    let left = quantity;
    const updates: Array<{ id: string; take: number }> = [];
    for (const row of rows) {
      const take = Math.min(row.quantity, left);
      if (take > 0) updates.push({ id: row.id, take });
      left -= take;
      if (left === 0) break;
    }
    if (left > 0) throw new BadRequestException('Недостаточно бонусов для списания');
    await this.prisma.$transaction(
      updates.map((update) =>
        this.prisma.promotionCredit.update({
          where: { id: update.id },
          data: { quantity: { decrement: update.take } },
        }),
      ),
    );
    return this.balances(input.userId);
  }

  async revokeAll(type: CreditType): Promise<{ users: number }> {
    const users = await this.prisma.promotionCredit.findMany({
      where: { type, quantity: { gt: 0 } },
      distinct: ['userId'],
      select: { userId: true },
    });
    await this.prisma.promotionCredit.updateMany({
      where: { type, quantity: { gt: 0 } },
      data: { quantity: 0 },
    });
    return { users: users.length };
  }

  async grantAll(input: { type: CreditType; quantity: number; note?: string; createdById?: string }) {
    const quantity = Math.trunc(input.quantity);
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 100) {
      throw new BadRequestException('quantity должен быть от 1 до 100');
    }
    const users = await this.prisma.user.findMany({
      where: { status: { not: 'DELETED' }, deletedAt: null },
      select: { id: true },
    });
    for (let i = 0; i < users.length; i += 500) {
      const chunk = users.slice(i, i + 500);
      await this.prisma.promotionCredit.createMany({
        data: chunk.map((user) => ({
          userId: user.id,
          type: input.type,
          quantity,
          source: 'ADMIN_GRANT',
          note: input.note,
          createdById: input.createdById,
        })),
      });
    }
    return { users: users.length, quantity, type: input.type };
  }

  /** Списывает один бонус и возвращает тип для применения к объявлению. */
  async consume(userId: string, type: CreditType): Promise<void> {
    const now = new Date();
    const credit = await this.prisma.promotionCredit.findFirst({
      where: {
        userId,
        type,
        quantity: { gt: 0 },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!credit) throw new BadRequestException('Нет доступных бонусов этого типа');
    await this.prisma.promotionCredit.update({
      where: { id: credit.id },
      data: { quantity: { decrement: 1 } },
    });
  }
}
