import { z } from 'zod';
import { DateTime, Id, PageOf, PaginationQuery } from './common.js';
import { OrderStatus, PromotionType } from './enums.js';

// Источник правды по тарифным "kind" — т.к. в схеме Tariff.code произвольный
// (BASIC, DEALER_S, BOOST_1D, TOP_7D, ...), а семантика хранится в features.kind.
export const TariffKind = z
  .enum(['BOOST', 'TOP', 'PREMIUM', 'URGENT', 'DEALER'])
  .openapi('TariffKind');

export const TariffFeatures = z
  .object({
    kind: TariffKind,
    // Для BOOST/TOP/PREMIUM — длительность действия продвижения в днях.
    promotionDays: z.number().int().positive().optional(),
    // Для DEALER — лимиты в пакете.
    dealer: z
      .object({
        activeListingsLimit: z.number().int().positive(),
        premiumPerMonth: z.number().int().nonnegative(),
      })
      .optional(),
  })
  .openapi('TariffFeatures');

export const TariffDto = z
  .object({
    id: Id,
    code: z.string(),
    name: z.string(),
    priceRub: z.number().int().nonnegative(),
    durationDays: z.number().int().nullable(),
    features: TariffFeatures,
    isActive: z.boolean(),
  })
  .openapi('TariffDto');

export const TariffsResponse = z.object({ items: z.array(TariffDto) }).openapi('TariffsResponse');

export const CreateTariffRequest = z
  .object({
    code: z
      .string()
      .min(2)
      .max(40)
      .regex(/^[A-Z0-9_]+$/, 'Только UPPER_SNAKE_CASE.'),
    name: z.string().min(2).max(100),
    priceRub: z.number().int().nonnegative(),
    durationDays: z.number().int().positive().nullable().optional(),
    features: TariffFeatures,
    isActive: z.boolean().optional().default(true),
  })
  .openapi('CreateTariffRequest');

export const UpdateTariffRequest = CreateTariffRequest.partial()
  .extend({})
  .openapi('UpdateTariffRequest');

export const CreateOrderRequest = z
  .object({
    tariffCode: z.string().min(1),
    listingId: Id.optional(),
  })
  .openapi('CreateOrderRequest');

export const OrderDto = z
  .object({
    id: Id,
    userId: Id,
    tariffId: Id,
    tariffCode: z.string(),
    listingId: Id.nullable(),
    amountRub: z.number().int().nonnegative(),
    status: OrderStatus,
    provider: z.string(),
    providerId: z.string().nullable(),
    paymentUrl: z.string().url().nullable(),
    paidAt: DateTime.nullable(),
    createdAt: DateTime,
  })
  .openapi('OrderDto');

export const OrderListResponse = PageOf(OrderDto).openapi('OrderListResponse');

export const OrderListQuery = PaginationQuery.openapi('OrderListQuery');

export const CreateOrderResponse = z
  .object({
    orderId: Id,
    paymentUrl: z.string().url(),
  })
  .openapi('CreateOrderResponse');

export const PromotionDto = z
  .object({
    type: PromotionType,
    until: DateTime,
  })
  .openapi('PromotionDto');

export const DealerLimitsDto = z
  .object({
    activeListingsLimit: z.number().int().nonnegative(),
    premiumPerMonth: z.number().int().nonnegative(),
    activeUntil: DateTime.nullable(),
  })
  .openapi('DealerLimitsDto');

// ЮKassa webhook — opaque payload, валидация подписи на сервере.
export const YookassaWebhookRequest = z
  .object({
    type: z.literal('notification'),
    event: z.string(),
    object: z.record(z.string(), z.unknown()),
  })
  .openapi('YookassaWebhookRequest');
