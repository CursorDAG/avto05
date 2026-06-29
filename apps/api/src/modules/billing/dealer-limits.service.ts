import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

import { tariffFeatures } from './billing-events.service.js';

export interface DealerLimits {
  activeListingsLimit: number;
  premiumPerMonth: number;
  activeUntil: Date | null;
}

const FREE_DEALER_LIMITS: DealerLimits = {
  activeListingsLimit: 0,
  premiumPerMonth: 0,
  activeUntil: null,
};

@Injectable()
export class DealerLimitsService {
  constructor(private readonly prisma: PrismaService) {}

  // Возвращает действующие на сейчас лимиты дилера. Источник — последний
  // оплаченный Order по тарифу с features.kind === "DEALER", с учётом
  // Tariff.durationDays. Если несколько активных пакетов — берём максимумы.
  async getCurrent(userId: string, now: Date = new Date()): Promise<DealerLimits> {
    const orders = await this.prisma.order.findMany({
      where: { userId, status: 'PAID' },
      include: { tariff: true },
      orderBy: { paidAt: 'desc' },
    });
    const result = { ...FREE_DEALER_LIMITS };
    for (const order of orders) {
      const features = tariffFeatures(order.tariff);
      if (features.kind !== 'DEALER' || !features.dealer) continue;
      const paidAt = order.paidAt ?? order.createdAt;
      const durationDays = order.tariff.durationDays ?? 30;
      const expiresAt = new Date(paidAt.getTime() + durationDays * 24 * 3600 * 1000);
      if (expiresAt <= now) continue;
      if (features.dealer.activeListingsLimit > result.activeListingsLimit) {
        result.activeListingsLimit = features.dealer.activeListingsLimit;
      }
      if (features.dealer.premiumPerMonth > result.premiumPerMonth) {
        result.premiumPerMonth = features.dealer.premiumPerMonth;
      }
      if (!result.activeUntil || expiresAt > result.activeUntil) {
        result.activeUntil = expiresAt;
      }
    }
    return result;
  }
}
