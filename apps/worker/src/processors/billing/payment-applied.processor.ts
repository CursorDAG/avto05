import type { PrismaClient } from '@avto05/db';
import type { ListingPromotionChangedPayload } from '@avto05/types';
import type { TariffFeatures } from '@avto05/validators';
import { Queue, Worker } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';
import type { z } from 'zod';

import { computePromotionEffect, mergePromotions, promotionRank } from './promotion.calc.js';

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

export interface PaymentAppliedRuntime {
  worker: Worker<JobData>;
  promotionQueue: Queue<ListingPromotionChangedPayload>;
  close: () => Promise<void>;
}

export function createPaymentAppliedRuntime(deps: ProcessorDeps): PaymentAppliedRuntime {
  const log = deps.logger.child({ queue: QUEUE_PAYMENT_APPLIED });
  const promotionQueue = new Queue<ListingPromotionChangedPayload>(QUEUE_PROMOTION_CHANGED, {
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

      const features = order.tariff.features as unknown as z.infer<typeof TariffFeatures>;

      if (features.kind === 'DEALER') {
        log.info({ orderId, userId: order.userId }, 'dealer pack applied');
        return { applied: 'dealer' };
      }

      if (!order.listingId) {
        log.warn({ orderId }, 'promotion order without listingId');
        return { skipped: 'no-listing' };
      }

      // Единый now на расчёт эффекта и merge: при продлении того же типа
      // срок = остаток + длительность, поэтому расхождение в миллисекунды
      // между двумя new Date() давало бы разный until у одинаковых оплат.
      const now = new Date();
      const effect = computePromotionEffect(features, order.tariff.durationDays ?? null, now);
      if (!effect) {
        return { skipped: 'no-effect' };
      }

      const applied = await deps.prisma.$transaction(async (tx) => {
        const listing = await tx.listing.findUnique({
          where: { id: order.listingId! },
          select: { id: true },
        });
        if (!listing) return null;

        // Блокировка строки листинга сериализует параллельные оплаты: иначе
        // read-modify-write по ListingPromotion мог потерять продвижение.
        await tx.$queryRaw`SELECT "id" FROM "Listing" WHERE "id" = ${listing.id} FOR UPDATE`;

        // Оплата одного типа НЕ перезаписывает другой: продвижения живут
        // отдельными строками ListingPromotion (TOP и URGENT сосуществуют).
        const current = await tx.listingPromotion.findMany({
          where: { listingId: listing.id },
          select: { type: true, until: true },
        });
        const promotions = mergePromotions(current, effect, now);

        // Заменяем строки целиком: merge уже отбросил истёкшие и продлил
        // совпавший тип, поэтому таблица остаётся единственным источником
        // истины о наборе активных продвижений.
        await tx.listingPromotion.deleteMany({ where: { listingId: listing.id } });
        if (promotions.length > 0) {
          await tx.listingPromotion.createMany({
            data: promotions.map((promotion) => ({
              listingId: listing.id,
              type: promotion.type,
              until: promotion.until,
              // @updatedAt задаётся клиентом Prisma; в createMany передаём явно.
              updatedAt: now,
            })),
          });
        }

        return { id: listing.id, promotions };
      });

      if (!applied) {
        return { skipped: 'listing-not-found' };
      }

      const payload: ListingPromotionChangedPayload = {
        listingId: applied.id,
        promotions: applied.promotions.map((promotion) => ({
          type: promotion.type,
          until: promotion.until.toISOString(),
        })),
        reason: 'PAID',
      };

      // Эмит контракт-event для трека D (search reindex).
      // [phase-2.5 drive-by] BullMQ запрещает `:` в jobId (зарезервирован под
      // key-prefix). Раньше jobId содержал двоеточия — webhook падал в 500
      // 'Custom Id cannot contain :'. Поэтому снимок продвижений кодируем
      // epoch-миллисекундами, а не ISO-строкой.
      const promotionKey = applied.promotions
        .map((promotion) => `${promotion.type}-${promotion.until.getTime()}`)
        .join('_');
      await promotionQueue.add('changed', payload, {
        jobId: `promo-${applied.id}-${promotionKey}`,
      });

      log.info(
        {
          orderId,
          listingId: applied.id,
          promotions: applied.promotions.map((promotion) => promotion.type),
          promotionRank: promotionRank(applied.promotions),
        },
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
