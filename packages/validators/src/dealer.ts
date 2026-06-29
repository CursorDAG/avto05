// [track-W14] Dealer profile — Zod-схемы для смены типа дилера и публичного списка.
import { z } from "zod";
import { DateTime, Id, PageOf } from "./common.js";
import { DealerType } from "./enums.js";

// Тип, который дилер может выставить себе сам. SERVICE_STATION — V2 (см. PARTS-PLAN §6),
// в W14 пользовательский UI его не показывает. На уровне схемы эта константа же —
// единый источник правды для controller'ов и тестов.
export const dealerTypeSelfAssignable = z.enum([
  "DEALERSHIP",
  "DISMANTLING",
  "PARTS_SHOP",
]);
export type DealerTypeSelfAssignable = z.infer<typeof dealerTypeSelfAssignable>;

export const dealerTypeSchema = DealerType.openapi("DealerType");

export const dealerProfileUpdateSchema = z
  .object({
    type: dealerTypeSelfAssignable,
  })
  .openapi("DealerProfileUpdateRequest");

export const DealerProfilePrivateDto = z
  .object({
    type: dealerTypeSchema,
    companyName: z.string(),
    status: z.enum(["PENDING", "ACTIVE", "SUSPENDED", "REJECTED"]),
  })
  .openapi("DealerProfilePrivateDto");

export const DealerListItemDto = z
  .object({
    userId: Id,
    name: z.string(),
    avatarUrl: z.string().url().nullable(),
    type: dealerTypeSchema,
    companyName: z.string(),
    region: z.string().nullable(),
    city: z.string().nullable(),
    regionId: Id.nullable(),
    listingsCount: z.number().int().nonnegative(),
    createdAt: DateTime,
  })
  .openapi("DealerListItemDto");

export const DealerListResponse = PageOf(DealerListItemDto).openapi("DealerListResponse");

export const dealerListQuerySchema = z
  .object({
    type: dealerTypeSchema.optional(),
    regionId: Id.optional(),
    cursor: z.string().optional(),
    limit: z
      .union([z.string(), z.number()])
      .transform((v) => (typeof v === "string" ? Number(v) : v))
      .pipe(z.number().int().min(1).max(100))
      .optional(),
  })
  .openapi("DealerListQuery");
