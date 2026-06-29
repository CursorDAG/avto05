import type { PrismaClient } from '@avto05/db';
import { Worker } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

// [track-I] Имена и payload-структуры реплицированы из
// apps/api/src/modules/reviews/queue.ts. В будущем — переехать в @avto05/types,
// см. HANDOVER-track-I.md (deviation #2).
export const REVIEW_RATING_RECALC_QUEUE = 'review.rating-recalc';

export interface ReviewRatingRecalcJob {
  reviewId: string;
  targetUserId: string;
  reason: 'APPROVED' | 'REJECTED' | 'BACKFILL';
}

interface ProcessorDeps {
  redis: Redis;
  prisma: PrismaClient;
  logger: Logger;
  // [worker-audit] dedicated connection per Worker; см. queue/worker-connection.ts
  createWorkerConnection?: () => Redis;
}

export function createReviewRatingWorker(
  deps: ProcessorDeps,
): Worker<ReviewRatingRecalcJob> {
  const log = deps.logger.child({ queue: REVIEW_RATING_RECALC_QUEUE });

  const worker = new Worker<ReviewRatingRecalcJob>(
    REVIEW_RATING_RECALC_QUEUE,
    async (job) => {
      const { targetUserId, reviewId, reason } = job.data;
      const result = await recalcUserRating(deps.prisma, targetUserId);
      log.info(
        {
          jobId: job.id,
          reviewId,
          targetUserId,
          reason,
          ...result,
        },
        'review.rating-recalc done',
      );
      return result;
    },
    { connection: deps.createWorkerConnection?.() ?? deps.redis, concurrency: 2 },
  );

  worker.on('failed', (job, err) => {
    log.error(
      { jobId: job?.id, reviewId: job?.data?.reviewId, err: err.message },
      'review.rating-recalc job failed',
    );
  });

  return worker;
}

export async function recalcUserRating(
  prisma: PrismaClient,
  userId: string,
): Promise<{ average: number; count: number }> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.review.findMany({
      where: { targetUserId: userId, status: 'APPROVED' },
      select: { rating: true },
    });
    const count = rows.length;
    const sum = rows.reduce((acc, r) => acc + r.rating, 0);
    const average = count === 0 ? 0 : Math.round((sum / count) * 100) / 100;
    await tx.user.update({
      where: { id: userId },
      data: { rating: average, reviewsCount: count },
    });
    return { average, count };
  });
}
