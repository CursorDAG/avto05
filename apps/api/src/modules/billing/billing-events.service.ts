import { type PrismaClient, type Tariff } from '@avto05/db';
import type { TariffFeatures } from '@avto05/validators';
import { Inject, Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import type { z } from 'zod';

import { REDIS } from '../../common/redis/redis.module.js';

import { BILLING_QUEUES } from './billing.constants.js';

type Features = z.infer<typeof TariffFeatures>;

interface PromotionChangedPayload {
  listingId: string;
  promotionType: 'BOOST' | 'HIGHLIGHT' | 'TOP' | 'PREMIUM' | null;
  promotedUntil: string | null;
  reason: 'PAID' | 'EXPIRED' | 'REFUNDED';
}

interface PaymentAppliedPayload {
  orderId: string;
}

@Injectable()
export class BillingEventsService {
  private readonly paymentApplied: Queue<PaymentAppliedPayload>;
  private readonly listingPromotionChanged: Queue<PromotionChangedPayload>;

  constructor(@Inject(REDIS) private readonly redis: Redis) {
    const defaults = {
      attempts: 5,
      backoff: { type: 'exponential' as const, delay: 2000 },
      removeOnComplete: { count: 200 },
      removeOnFail: { age: 7 * 24 * 3600 },
    };
    this.paymentApplied = new Queue(BILLING_QUEUES.paymentApplied, {
      connection: this.redis,
      defaultJobOptions: defaults,
    });
    this.listingPromotionChanged = new Queue(BILLING_QUEUES.listingPromotionChanged, {
      connection: this.redis,
      defaultJobOptions: defaults,
    });
  }

  async enqueuePaymentApplied(orderId: string): Promise<void> {
    await this.paymentApplied.add(
      'apply',
      { orderId },
      { jobId: `apply-${orderId}` },
    );
  }

  async emitPromotionChanged(payload: PromotionChangedPayload): Promise<void> {
    await this.listingPromotionChanged.add('changed', payload, {
      jobId: `promo-${payload.listingId}-${payload.promotedUntil ?? 'null'}`,
    });
  }

  async onShutdown(): Promise<void> {
    await Promise.all([
      this.paymentApplied.close(),
      this.listingPromotionChanged.close(),
    ]);
  }
}

export function tariffFeatures(tariff: Pick<Tariff, 'features'>): Features {
  // Tariff.features — Json в Prisma. Парсинг здесь делает явное допущение,
  // что admin-CRUD валидирует TariffFeatures на входе.
  return tariff.features as unknown as Features;
}

export type { PaymentAppliedPayload, PromotionChangedPayload };
export type BillingPrisma = PrismaClient;
