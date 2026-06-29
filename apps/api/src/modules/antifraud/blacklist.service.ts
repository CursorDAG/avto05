// [track-K] BlacklistService: проверки и доступ к BlacklistEntry.
// Используется при регистрации (email/IP), при сабмите листинга (phone/IP)
// и из scoring-процессора (как сигнал).

import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

export type BlacklistKind = 'PHONE' | 'EMAIL' | 'IP';

export interface BlacklistHit {
  type: BlacklistKind;
  value: string;
  reason: string;
}

@Injectable()
export class BlacklistService {
  constructor(private readonly prisma: PrismaService) {}

  async check(type: BlacklistKind, value: string): Promise<BlacklistHit | null> {
    if (!value) return null;
    const normalized = this.normalize(type, value);
    const now = new Date();
    const entry = await this.prisma.blacklistEntry.findFirst({
      where: {
        type,
        value: normalized,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      select: { type: true, value: true, reason: true },
    });
    return entry as BlacklistHit | null;
  }

  async checkMany(items: Array<{ type: BlacklistKind; value: string }>): Promise<BlacklistHit[]> {
    const results = await Promise.all(items.map((i) => this.check(i.type, i.value)));
    return results.filter((r): r is BlacklistHit => r !== null);
  }

  normalize(type: BlacklistKind, value: string): string {
    switch (type) {
      case 'EMAIL':
        return value.trim().toLowerCase();
      case 'PHONE':
        return value.replace(/\s+/g, '');
      case 'IP':
        return value.trim();
    }
  }
}
