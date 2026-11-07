import { z } from "zod";
import { Cursor, DateTime, Id, Money } from "./common.js";
import {
  BodyType,
  Condition,
  DriveType,
  FuelType,
  ListingKind,
  ListingSort,
  PartCondition,
  PartOriginality,
  Transmission,
  VehicleAccounting,
} from "./enums.js";
import { normalizePartNumber } from "./parts.js";

const NumQuery = z.coerce.number();
const IntQuery = z.coerce.number().int();
const BoolQuery = z
  .union([z.boolean(), z.enum(["true", "false"])])
  .transform((v) => v === true || v === "true");

export const ListingFilters = z
  .object({
    q: z.string().max(128).optional(),
    categoryId: Id.optional(),
    brandId: Id.optional(),
    modelId: Id.optional(),
    generationId: Id.optional(),
    authorId: Id.optional(),
    yearFrom: IntQuery.optional(),
    yearTo: IntQuery.optional(),
    priceFrom: NumQuery.optional(),
    priceTo: NumQuery.optional(),
    mileageFrom: IntQuery.optional(),
    mileageTo: IntQuery.optional(),
    engineVolumeFrom: NumQuery.optional(),
    engineVolumeTo: NumQuery.optional(),
    enginePowerFrom: IntQuery.optional(),
    enginePowerTo: IntQuery.optional(),
    transmission: z.array(Transmission).optional(),
    fuelType: z.array(FuelType).optional(),
    drive: z.array(DriveType).optional(),
    bodyType: z.array(BodyType).optional(),
    condition: z.array(Condition).optional(),
    regionId: Id.optional(),
    cityId: Id.optional(),
    radiusKm: NumQuery.optional(),
    lat: NumQuery.optional(),
    lng: NumQuery.optional(),
    onlyWithPhoto: BoolQuery.optional(),
    isNegotiable: BoolQuery.optional(),
    customsCleared: BoolQuery.optional(),
    vehicleAccounting: z.array(VehicleAccounting).optional(),
    // [track-W12] Parts API — фильтры запчастей. Без kind — back-compat: выдача
    // включает все типы (VEHICLE + PART + WHEEL), как и до W12. Явный
    // kind=VEHICLE сохраняет старое поведение клиентов, явно фильтрующих авто.
    kind: ListingKind.optional(),
    partCategorySlug: z
      .string()
      .min(3)
      .max(120)
      .regex(/^parts(\/[a-z0-9-]+)+$/)
      .optional(),
    partCondition: PartCondition.optional(),
    partOriginality: PartOriginality.optional(),
    partNumber: z
      .string()
      .min(1)
      .max(80)
      .transform(normalizePartNumber)
      .optional(),
    partBrand: z.string().min(1).max(64).optional(),
    compatibleBrandId: Id.optional(),
    compatibleModelId: Id.optional(),
    sort: ListingSort.optional(),
    cursor: Cursor,
    limit: IntQuery.min(1).max(100).default(20),
  })
  .openapi("ListingFilters");

export const SavedSearchFilters = ListingFilters.omit({ cursor: true, limit: true }).openapi(
  "SavedSearchFilters",
);

export const SavedSearchDto = z
  .object({
    id: Id,
    name: z.string(),
    filters: SavedSearchFilters,
    notifyByPush: z.boolean(),
    notifyByEmail: z.boolean(),
    notifyByTg: z.boolean(),
    lastNotifiedAt: DateTime.nullable(),
    createdAt: DateTime,
  })
  .openapi("SavedSearchDto");

export const CreateSavedSearchRequest = z
  .object({
    name: z.string().min(1).max(64),
    filters: SavedSearchFilters,
    notifyByPush: z.boolean().default(true),
    notifyByEmail: z.boolean().default(false),
    notifyByTg: z.boolean().default(false),
  })
  .openapi("CreateSavedSearchRequest");

export const SavedSearchListResponse = z
  .object({ items: z.array(SavedSearchDto) })
  .openapi("SavedSearchListResponse");

// Re-export aliases for "search" domain.
export const SearchListingsQuery = ListingFilters.openapi("SearchListingsQuery");

// Helper unused but kept for consistency.
void Money;
