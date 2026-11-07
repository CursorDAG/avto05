import { type PrismaClient, type Tariff } from '@avto05/db';
import type { ListingPromotionChangedPayload } from '@avto05/types';
import type { TariffFeatures } from '@avto05/validators';
import { Inject, Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import type { z } from 'zod';

import { REDIS } from '../../common/redis/redis.module.js';

import { BILLING_QUEUES } from './billing.constants.js';

type Features = z.infer<typeof TariffFeatures>;

type PromotionChangedPayload = ListingPromotionChangedPayload;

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
    await this.paymentApplied.add('apply', { orderId }, { jobId: `apply-${orderId}` });
  }

  async emitPromotionChanged(payload: PromotionChangedPayload): Promise<void> {
    // BullMQ запрещает ':' в кастомном jobId (это разделитель имени очереди),
    // а ISO-строка until содержит двоеточия — поэтому в ключ идёт epoch-ms.
    const snapshot = payload.promotions
      .map((promotion) => `${promotion.type}-${Date.parse(promotion.until)}`)
      .join('_');
    await this.listingPromotionChanged.add('changed', payload, {
      jobId: `promo-${payload.listingId}-${payload.reason}-${snapshot || 'none'}`,
    });
  }

  async onShutdown(): Promise<void> {
    await Promise.all([this.paymentApplied.close(), this.listingPromotionChanged.close()]);
  }
}

export function tariffFeatures(tariff: Pick<Tariff, 'features'>): Features {
  // Tariff.features — Json в Prisma. Парсинг здесь делает явное допущение,
  // что admin-CRUD валидирует TariffFeatures на входе.
  return tariff.features as unknown as Features;
}

export type { PaymentAppliedPayload, PromotionChangedPayload };
export type BillingPrisma = PrismaClient;
