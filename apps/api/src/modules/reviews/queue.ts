// Очереди трека I. Имена не входят в общий QUEUES-реестр (@avto05/types) —
// чтобы не править shared-файл; контракт документируется в HANDOVER-track-I.md.

export const REVIEW_RATING_RECALC_QUEUE = 'review.rating-recalc';

export interface ReviewRatingRecalcJob {
  reviewId: string;
  targetUserId: string;
  reason: 'APPROVED' | 'REJECTED' | 'BACKFILL';
}
