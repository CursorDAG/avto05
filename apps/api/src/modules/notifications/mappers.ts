// [phase-2.5 #3] Pure-функции маппинга доменных событий
// (notification.event) в NotificationEvent для BullMQ-очереди.
// Перенесены из удалённого legacy-adapters.ts. Без I/O.

import type {
  BillingPaymentFailedPayload,
  BillingPaymentSuccessPayload,
  ChatMessageCreatedPayload,
  NotificationEvent,
  ReviewCreatedPayload,
} from '@avto05/validators';

export function mapChatMessageToNotification(
  event: ChatMessageCreatedPayload,
): NotificationEvent {
  const preview = event.body.length > 140 ? `${event.body.slice(0, 140)}…` : event.body;
  return {
    type: 'NEW_MESSAGE',
    userId: event.recipientId,
    title: 'Новое сообщение',
    body: preview,
    meta: {
      conversationId: event.conversationId,
      messageId: event.messageId,
      senderId: event.senderId,
      url: `/messages/${event.conversationId}`,
      flaggedPii: event.flaggedPii,
    },
    dedupeKey: `chat-msg-${event.messageId}`,
  };
}

export function mapNewReviewToNotification(
  data: ReviewCreatedPayload,
): NotificationEvent {
  const stars = '★'.repeat(Math.max(1, Math.min(5, data.rating)));
  return {
    type: 'NEW_REVIEW',
    userId: data.targetUserId,
    title: `Новый отзыв ${stars}`,
    body: `${data.authorName} оставил вам отзыв.`,
    meta: {
      reviewId: data.reviewId,
      authorId: data.authorId,
      rating: data.rating,
      reviewType: data.type,
      ...(data.conversationId ? { conversationId: data.conversationId } : {}),
      url: `/users/${data.targetUserId}#reviews`,
    },
    dedupeKey: `review-new-${data.reviewId}`,
  };
}

export function mapPaymentSuccessToNotification(
  data: BillingPaymentSuccessPayload,
): NotificationEvent {
  return {
    type: 'PAYMENT_SUCCESS',
    userId: data.userId,
    title: 'Платёж прошёл',
    body: `Оплачено ${data.amountRub} ₽ по тарифу ${data.tariffCode}.`,
    meta: {
      orderId: data.orderId,
      tariffCode: data.tariffCode,
      amountRub: data.amountRub,
      url: `/me/orders/${data.orderId}`,
    },
    dedupeKey: `billing-success-${data.orderId}`,
  };
}

export function mapPaymentFailedToNotification(
  data: BillingPaymentFailedPayload,
): NotificationEvent {
  return {
    type: 'ORDER_FAILED',
    userId: data.userId,
    title: 'Платёж не прошёл',
    body: `Не удалось завершить оплату. Причина: ${data.reason}.`,
    meta: {
      orderId: data.orderId,
      reason: data.reason,
      url: `/me/orders/${data.orderId}`,
    },
    dedupeKey: `billing-failed-${data.orderId}`,
  };
}
