import type { Order, Tariff } from '@avto05/db';
import type { OrderDto, TariffDto } from '@avto05/validators';
import type { z } from 'zod';

import { tariffFeatures } from './billing-events.service.js';

type TariffOut = z.infer<typeof TariffDto>;
type OrderOut = z.infer<typeof OrderDto>;

export function mapTariff(t: Tariff): TariffOut {
  return {
    id: t.id,
    code: t.code,
    name: t.name,
    priceRub: t.priceRub,
    durationDays: t.durationDays ?? null,
    features: tariffFeatures(t),
    isActive: t.isActive,
  };
}

export function mapOrder(o: Order & { tariff: Tariff }, paymentUrl?: string | null): OrderOut {
  return {
    id: o.id,
    userId: o.userId,
    tariffId: o.tariffId,
    tariffCode: o.tariff.code,
    listingId: o.listingId ?? null,
    amountRub: o.amountRub,
    status: o.status,
    provider: o.provider,
    providerId: o.providerId ?? null,
    paymentUrl: paymentUrl ?? null,
    paidAt: o.paidAt ? o.paidAt.toISOString() : null,
    createdAt: o.createdAt.toISOString(),
  };
}
