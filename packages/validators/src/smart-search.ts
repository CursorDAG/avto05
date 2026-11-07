import { z } from "zod";
import { Id } from "./common.js";

/** Что удалось распознать в свободном запросе. */
export const SmartSearchIntent = z
  .object({
    text: z.string().nullable(),
    year: z.number().int().nullable(),
    brand: z.object({ id: Id, name: z.string() }).nullable(),
    model: z.object({ id: Id, name: z.string(), brandId: Id }).nullable(),
    city: z.object({ id: Id, name: z.string() }).nullable(),
  })
  .openapi("SmartSearchIntent");

/**
 * Насколько пришлось ослабить запрос, чтобы что-то найти.
 * EXACT — всё совпало; дальше — что именно отбросили.
 */
export const SmartSearchMatch = z
  .enum([
    "EXACT",
    "OTHER_YEAR",
    "OTHER_MODEL",
    "OTHER_CITY",
    "OTHER_BRAND",
    "TEXT_ONLY",
    "NOTHING",
  ])
  .openapi("SmartSearchMatch");

export const SmartSearchQuery = z
  .object({
    q: z.string().min(1).max(128),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .openapi("SmartSearchQuery");

export const SmartSearchResponse = z
  .object({
    intent: SmartSearchIntent,
    match: SmartSearchMatch,
    /** Города, по которым шёл поиск при ослаблении (в порядке удалённости). */
    nearbyCities: z.array(z.object({ id: Id, name: z.string(), distanceKm: z.number() })),
    items: z.array(z.any()).openapi({ description: "ListingListItem[] (см. ListingListResponse)." }),
  })
  .openapi("SmartSearchResponse");
