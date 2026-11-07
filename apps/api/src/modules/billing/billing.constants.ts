// Имена BullMQ-очередей, используемых для эмита domain-events из биллинга.
// Контракты для треков H (notifications) и D (search-индекс).
// Названия сознательно совпадают с тем, что задокументировано
// в HANDOVER-track-J.md — менять только синхронно с теми треками.
export const BILLING_QUEUES = {
  // Внутренний — пост-PAID-эффекты (применить promotion на Listing,
  // обновить дилерские лимиты). Потребитель — apps/worker.
  paymentApplied: 'billing.payment-applied',
  // Контракт для трека D. Payload: { listingId, promotions: [{ type, until }], reason, action? };
  // снимок активных продвижений — см. ListingPromotionChangedPayload в @avto05/types.
  listingPromotionChanged: 'listing.promotion-changed',
} as const;

export type BillingQueueName = (typeof BILLING_QUEUES)[keyof typeof BILLING_QUEUES];

export const BILLING_PROVIDER = 'YOOKASSA';

// Идемпотентный ключ Redis для webhook'а: TTL 14 дней — достаточно, чтобы
// перекрыть retry-окно ЮKassa и избежать повторного применения эффекта.
export const WEBHOOK_IDEMPOTENCY_TTL_SECONDS = 14 * 24 * 3600;
