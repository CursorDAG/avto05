import type { SellerBadgeDto } from '@avto05/validators';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';

import { PrismaService } from '../prisma/prisma.service.js';

export interface BadgeSourceFacts {
  role: 'USER' | 'DEALER' | 'MODERATOR' | 'ADMIN' | 'SUPERADMIN';
  hasVerifiedPhone: boolean;
  hasApprovedVerification: boolean;
  createdAt: Date;
  isDealer: boolean;
}

export type SellerBadge = z.infer<typeof SellerBadgeDto>;

const MS_IN_YEAR = 365.25 * 24 * 60 * 60 * 1000;

// Чистая функция — не ходит в БД. Тестируется без моков.
export function computeSellerBadges(
  facts: BadgeSourceFacts,
  now: Date = new Date(),
): SellerBadge[] {
  const badges: SellerBadge[] = [];

  if (facts.hasVerifiedPhone && facts.hasApprovedVerification) {
    badges.push({
      kind: 'VERIFIED',
      label: 'Проверенный',
      detail: 'Телефон и документы продавца подтверждены.',
    });
  }

  if (facts.role === 'DEALER' || facts.isDealer) {
    badges.push({
      kind: 'DEALER',
      label: 'Дилер',
      detail: 'Аккаунт автосалона / профессиональный продавец.',
    });
  }

  const tenureMs = now.getTime() - facts.createdAt.getTime();
  if (tenureMs > 0) {
    const years = Math.floor(tenureMs / MS_IN_YEAR);
    if (years >= 1) {
      badges.push({
        kind: 'TENURE',
        label: `На сайте ${years} ${pluralYears(years)}`,
        years,
        since: facts.createdAt.toISOString(),
      });
    }
  }

  return badges;
}

function pluralYears(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'год';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'года';
  return 'лет';
}

@Injectable()
export class BadgesService {
  constructor(private readonly prisma: PrismaService) {}

  async forUser(userId: string): Promise<SellerBadge[]> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        role: true,
        isDealer: true,
        createdAt: true,
        verificationRequest: { select: { status: true } },
        _count: { select: { verifiedPhones: true } },
      },
    });
    if (!user) return [];
    return computeSellerBadges({
      role: user.role,
      isDealer: user.isDealer,
      createdAt: user.createdAt,
      hasVerifiedPhone: user._count.verifiedPhones > 0,
      hasApprovedVerification: user.verificationRequest?.status === 'APPROVED',
    });
  }
}
