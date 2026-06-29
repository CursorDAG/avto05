// Контракт уведомлений: enum типов событий, фабрики job-payload, имена очередей.
// Источник правды для api ↔ worker ↔ web ↔ bot. Любая правка — contract-change.

import { z } from "zod";
import { Id } from "./common.js";
import { NotificationChannel } from "./enums.js";

// Событие домена. Имя коррелирует с triggers других треков (G/J/I/listings).
export const NotificationEventType = z.enum([
  "EMAIL_VERIFY",
  "LISTING_APPROVED",
  "LISTING_REJECTED",
  "NEW_MESSAGE",
  "NEW_RESPONSE",
  "NEW_REVIEW",
  "PAYMENT_SUCCESS",
  "ORDER_FAILED",
]);
export type NotificationEventType = z.infer<typeof NotificationEventType>;

// Канал, ключ для preferences.channels (matrix channel × event).
export const NotificationChannelKey = NotificationChannel;
export type NotificationChannelKey = z.infer<typeof NotificationChannelKey>;

// Событие из других треков → notifications worker.
// Producer: треки G (chat), J (billing), I (reviews), listings.
// Consumer: track H worker (apps/worker/src/processors/notifications/events.processor.ts).
export const NotificationEvent = z
  .object({
    type: NotificationEventType,
    userId: Id,
    title: z.string().min(1).max(200),
    body: z.string().min(1).max(2000),
    meta: z.record(z.string(), z.unknown()).default({}),
    // Идемпотентный ключ от продьюсера (например, messageId, orderId).
    // Если пусто — генерируется из payload hash.
    dedupeKey: z.string().min(1).max(128).optional(),
  })
  .openapi("NotificationEventPayload");
export type NotificationEvent = z.infer<typeof NotificationEvent>;

// ----- Доменные события (in-process EventEmitter2 bus) -----
// [phase-2.5 #3] Единый канал `notification.event` для продьюсеров (chat,
// reviews, billing). Подписчик — NotificationsListener в api. Он маппит
// payload → NotificationEvent через mappers.ts и публикует в BullMQ
// `notifications.events`.

export const NOTIFICATION_DOMAIN_EVENT = "notification.event";

export const ChatMessageCreatedPayload = z.object({
  conversationId: Id,
  messageId: Id,
  senderId: Id,
  recipientId: Id,
  body: z.string(),
  createdAt: z.string(),
  flaggedPii: z.boolean(),
});
export type ChatMessageCreatedPayload = z.infer<typeof ChatMessageCreatedPayload>;

export const ReviewCreatedPayload = z.object({
  reviewId: Id,
  authorId: Id,
  authorName: z.string(),
  targetUserId: Id,
  rating: z.number().int(),
  type: z.enum(["BUYER_TO_SELLER", "SELLER_TO_BUYER"]),
  conversationId: Id.optional(),
  createdAt: z.string(),
});
export type ReviewCreatedPayload = z.infer<typeof ReviewCreatedPayload>;

export const BillingPaymentSuccessPayload = z.object({
  orderId: Id,
  userId: Id,
  amountRub: z.number().int().nonnegative(),
  tariffCode: z.string(),
});
export type BillingPaymentSuccessPayload = z.infer<typeof BillingPaymentSuccessPayload>;

export const BillingPaymentFailedPayload = z.object({
  orderId: Id,
  userId: Id,
  reason: z.string(),
});
export type BillingPaymentFailedPayload = z.infer<typeof BillingPaymentFailedPayload>;

export const NotificationDomainEvent = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("chat.message.created"),
    payload: ChatMessageCreatedPayload,
  }),
  z.object({
    type: z.literal("review.created"),
    payload: ReviewCreatedPayload,
  }),
  z.object({
    type: z.literal("billing.payment-success"),
    payload: BillingPaymentSuccessPayload,
  }),
  z.object({
    type: z.literal("billing.payment-failed"),
    payload: BillingPaymentFailedPayload,
  }),
]);
export type NotificationDomainEvent = z.infer<typeof NotificationDomainEvent>;
export type NotificationDomainEventType = NotificationDomainEvent["type"];

// Имя BullMQ-очередей. Производители публикуют в EVENTS, worker фан-аутит в каналы.
export const NOTIFICATION_QUEUES = {
  events: "notifications.events",
  email: "notifications.email",
  whatsapp: "notifications.whatsapp",
  push: "notifications.push",
  telegram: "notifications.telegram",
} as const;
export type NotificationQueueName =
  (typeof NOTIFICATION_QUEUES)[keyof typeof NOTIFICATION_QUEUES];

// Job-payload каждого канала.
export const EmailNotificationJob = z.object({
  to: z.string().email(),
  subject: z.string(),
  html: z.string(),
  text: z.string(),
  template: z.string(),
  notificationId: z.string().optional(),
  tags: z.record(z.string(), z.string()).optional(),
});
export type EmailNotificationJob = z.infer<typeof EmailNotificationJob>;

export const WhatsappNotificationJob = z.object({
  phone: z.string(),
  text: z.string(),
  notificationId: z.string().optional(),
});
export type WhatsappNotificationJob = z.infer<typeof WhatsappNotificationJob>;

export const PushNotificationJob = z.object({
  userId: z.string(),
  title: z.string(),
  body: z.string(),
  url: z.string().optional(),
  notificationId: z.string().optional(),
});
export type PushNotificationJob = z.infer<typeof PushNotificationJob>;

export const TelegramNotificationJob = z.object({
  chatId: z.string(),
  text: z.string(),
  notificationId: z.string().optional(),
});
export type TelegramNotificationJob = z.infer<typeof TelegramNotificationJob>;

// Push subscription DTO.
export const WebPushSubscriptionDto = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});
export type WebPushSubscriptionDto = z.infer<typeof WebPushSubscriptionDto>;

export const WebPushSubscribeRequest = z
  .object({
    subscription: WebPushSubscriptionDto,
    appVersion: z.string().max(32).optional(),
  })
  .openapi("WebPushSubscribeRequest");

export const TelegramLinkStartResponse = z
  .object({
    code: z.string().length(8),
    botUsername: z.string(),
    deepLink: z.string().url(),
    expiresAt: z.string(),
  })
  .openapi("TelegramLinkStartResponse");

// Дефолтная матрица предпочтений: какие события включены по каждому каналу.
// Используется при первом GET /me/notification-preferences и в worker если channels пустой.
export const DEFAULT_CHANNEL_MATRIX: Record<
  NotificationChannelKey,
  Partial<Record<NotificationEventType, boolean>>
> = {
  EMAIL: {
    EMAIL_VERIFY: true,
    LISTING_APPROVED: true,
    LISTING_REJECTED: true,
    NEW_MESSAGE: true,
    NEW_RESPONSE: true,
    NEW_REVIEW: true,
    PAYMENT_SUCCESS: true,
    ORDER_FAILED: true,
  },
  PUSH: {
    NEW_MESSAGE: true,
    NEW_RESPONSE: true,
    LISTING_APPROVED: true,
    LISTING_REJECTED: true,
    PAYMENT_SUCCESS: true,
  },
  TELEGRAM: {
    NEW_MESSAGE: true,
    NEW_RESPONSE: true,
    PAYMENT_SUCCESS: true,
  },
  SMS: {},
};

// WhatsApp вынесен из NotificationChannel: только критичные события +
// проверка verifiedPhone делается в роутере. Не сохраняется в matrix UI отдельно
// от телефонной верификации (если verifiedPhone есть — включается автоматически
// для критичных событий; пользователь может отключить через отдельный флаг).
export const CRITICAL_WHATSAPP_EVENTS: ReadonlySet<NotificationEventType> = new Set([
  "NEW_RESPONSE",
  "PAYMENT_SUCCESS",
]);
