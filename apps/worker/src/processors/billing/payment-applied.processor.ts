import type { PrismaClient } from '@avto05/db';
import { Queue, Worker } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

import {
  computePromotionEffect,
  mergePromotion,
  type PromotionEffect,
} from './promotion.calc.js';

export const QUEUE_PAYMENT_APPLIED = 'billing.payment-applied';
export const QUEUE_PROMOTION_CHANGED = 'listing.promotion-changed';

interface ProcessorDeps {
  redis: Redis;
  prisma: PrismaClient;
  logger: Logger;
  // [worker-audit] dedicated connection per Worker; см. queue/worker-connection.ts
  createWorkerConnection?: () => Redis;
}

interface JobData {
  orderId: string;
}

interface PromotionChangedPayload {
  listingId: string;
  promotionType: 'BOOST' | 'HIGHLIGHT' | 'TOP' | 'PREMIUM' | null;
  promotedUntil: string | null;
  reason: 'PAID' | 'EXPIRED' | 'REFUNDED';
}

export interface PaymentAppliedRuntime {
  worker: Worker<JobData>;
  promotionQueue: Queue<PromotionChangedPayload>;
  close: () => Promise<void>;
}

export function createPaymentAppliedRuntime(deps: ProcessorDeps): PaymentAppliedRuntime {
  const log = deps.logger.child({ queue: QUEUE_PAYMENT_APPLIED });
  const promotionQueue = new Queue<PromotionChangedPayload>(QUEUE_PROMOTION_CHANGED, {
    connection: deps.redis,
  });

  const worker = new Worker<JobData>(
    QUEUE_PAYMENT_APPLIED,
    async (job) => {
      const { orderId } = job.data;
      const order = await deps.prisma.order.findUnique({
        where: { id: orderId },
        include: { tariff: true },
      });
      if (!order) {
        log.warn({ orderId }, 'order not found, skip');
        return { skipped: 'order-not-found' };
      }
      if (order.status !== 'PAID') {
        log.warn({ orderId, status: order.status }, 'order not in PAID, skip');
        return { skipped: 'not-paid' };
      }

      const features = order.tariff.features as unknown as {
        kind: 'BOOST' | 'TOP' | 'PREMIUM' | 'DEALER';
        promotionDays?: number;
      };

      if (features.kind === 'DEALER') {
        log.info({ orderId, userId: order.userId }, 'dealer pack applied');
        return { applied: 'dealer' };
      }

      if (!order.listingId) {
        log.warn({ orderId }, 'promotion order without listingId');
        return { skipped: 'no-listing' };
      }

      const effect = computePromotionEffect(features, order.tariff.durationDays ?? null);
      if (!effect) {
        return { skipped: 'no-effect' };
      }

      const applied = await deps.prisma.$transaction(async (tx) => {
        const listing = await tx.listing.findUnique({
          where: { id: order.listingId! },
          select: { id: true, promotionType: true, promotedUntil: true },
        });
        if (!listing) return null;
        const merged: PromotionEffect = mergePromotion(
          { promotionType: listing.promotionType, promotedUntil: listing.promotedUntil },
          effect,
        );
        return tx.listing.update({
          where: { id: listing.id },
          data: {
            promotionType: merged.promotionType,
            promotedUntil: merged.promotedUntil,
          },
          select: { id: true, promotionType: true, promotedUntil: true },
        });
      });

      if (!applied) {
        return { skipped: 'listing-not-found' };
      }

      // Эмит контракт-event для трека D (search reindex).
      // [phase-2.5 drive-by] BullMQ запрещает `:` в jobId (зарезервирован под
      // key-prefix). Раньше jobId содержал двоеточия — webhook падал в 500
      // 'Custom Id cannot contain :'. Заменено на дефисы. Семантика
      // идемпотентности сохранена.
      await promotionQueue.add(
        'changed',
        {
          listingId: applied.id,
          promotionType: applied.promotionType,
          promotedUntil: applied.promotedUntil ? applied.promotedUntil.toISOString() : null,
          reason: 'PAID',
        },
        { jobId: `promo-${applied.id}-${applied.promotedUntil?.toISOString() ?? 'null'}` },
      );

      log.info(
        { orderId, listingId: applied.id, promotionType: applied.promotionType },
        'promotion applied',
      );
      return { applied: 'promotion', listingId: applied.id };
    },
    {
      connection: deps.createWorkerConnection?.() ?? deps.redis,
      concurrency: 2,
    },
  );

  worker.on('failed', (job, err) => {
    log.error(
      { jobId: job?.id, attempt: job?.attemptsMade ?? 0, err: err.message },
      'payment-applied job failed',
    );
  });

  return {
    worker,
    promotionQueue,
    async close() {
      await worker.close();
      await promotionQueue.close();
    },
  };
}
