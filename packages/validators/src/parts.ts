// [track-W11] Parts foundation — Zod-схемы для запчастей/шин/совместимости.
import { z } from "zod";
import { Id } from "./common.js";
import { CreateListingRequest } from "./listings.js";
import {
  PartCondition,
  PartOriginality,
  WheelTireSeason,
} from "./enums.js";

// Артикул нормализуется к uppercase, без пробелов/дефисов. Хранится так в Listing.partNumber.
const PART_NUMBER_NORMALIZED_RE = /^[A-Z0-9]{1,40}$/;

export function normalizePartNumber(raw: string): string {
  return raw.replace(/[\s\-]+/g, "").toUpperCase();
}

export const partNumberSchema = z
  .string()
  .min(1)
  .max(80)
  .transform(normalizePartNumber)
  .refine((v) => PART_NUMBER_NORMALIZED_RE.test(v), {
    message: "partNumber must contain only A-Z0-9 after normalization, length 1..40",
  });

export const PartCompatibility = z
  .object({
    brandId: Id,
    modelId: Id.optional(),
    generationId: Id.optional(),
    yearFrom: z.number().int().min(1900).max(2100).optional(),
    yearTo: z.number().int().min(1900).max(2100).optional(),
  })
  .refine(
    (v) => v.yearFrom == null || v.yearTo == null || v.yearFrom <= v.yearTo,
    { message: "yearFrom must be <= yearTo" },
  )
  .openapi("PartCompatibility");
export type PartCompatibility = z.infer<typeof PartCompatibility>;

export const partCompatibilitySchema = z
  .array(PartCompatibility)
  .min(1, { message: "at least one compatibility entry is required for PART" })
  .max(200);

// Атрибуты — свободный record; уточнённая валидация — через
// validatePartAttributesAgainstSchema против Category.attributesSchema.
export const PartAttributes = z.record(z.string(), z.unknown()).openapi("PartAttributes");
export type PartAttributes = z.infer<typeof PartAttributes>;

// Спец-схема для kind=WHEEL (колёса/шины).
export const wheelTireSchema = z
  .object({
    diameter: z.number().int().min(10).max(24),
    width: z.number().int().min(100).max(355),
    profile: z.number().int().min(25).max(85).optional(),
    loadIndex: z.number().int().min(50).max(150).optional(),
    speedIndex: z.string().min(1).max(2).optional(),
    season: WheelTireSeason.optional(),
    pcd: z.string().min(3).max(16).optional(),
    offset: z.number().int().min(-50).max(100).optional(),
  })
  .openapi("WheelTireAttributes");
export type WheelTireAttributes = z.infer<typeof wheelTireSchema>;

// Расширение базового CreateListingRequest для kind=PART|WHEEL.
// Для kind=VEHICLE/PART_REQUEST применяется исходный CreateListingRequest.
export const partListingCreateSchema = CreateListingRequest.extend({
  kind: z.enum(["PART", "WHEEL"]),
  partCategorySlug: z
    .string()
    .min(3)
    .max(120)
    .regex(/^parts(\/[a-z0-9-]+)+$/, {
      message: "partCategorySlug must start with parts/ and use kebab-case segments",
    }),
  partCondition: PartCondition,
  partOriginality: PartOriginality.optional(),
  partNumber: partNumberSchema.optional(),
  partBrand: z.string().min(1).max(64).optional(),
  compatibleVehicles: partCompatibilitySchema,
  attributes: PartAttributes.optional().default({}),
})
  .superRefine((val, ctx) => {
    if (val.kind === "PART" && val.compatibleVehicles.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["compatibleVehicles"],
        message: "PART listings require at least one compatibility entry",
      });
    }
  })
  .openapi("PartListingCreateRequest");

export type PartListingCreateInput = z.infer<typeof partListingCreateSchema>;

// ---------------------------------------------------------------------------
// validatePartAttributesAgainstSchema — runtime-валидатор атрибутов листинга
// против JSON-схемы категории (Category.attributesSchema).
// ---------------------------------------------------------------------------
//
// Формат attributesSchema (см. docs/PARTS-PLAN.md §3.2):
//   {
//     fields: [
//       { name, type: "enum"|"string"|"number"|"boolean", label, required?, enum?, maxLength?, min?, max? }
//     ]
//   }
//
// Возвращает discriminated union: { ok: true, data } | { ok: false, errors }.

const enumRegistry: Record<string, readonly string[]> = {
  PartCondition: PartCondition.options,
  PartOriginality: PartOriginality.options,
  WheelTireSeason: WheelTireSeason.options,
};

export const PartAttributeFieldSchema = z.object({
  name: z.string().min(1),
  type: z.enum(["enum", "string", "number", "boolean"]),
  label: z.string().min(1).optional(),
  required: z.boolean().optional(),
  enum: z.string().optional(),
  enumValues: z.array(z.string()).optional(),
  maxLength: z.number().int().positive().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
});
export type PartAttributeField = z.infer<typeof PartAttributeFieldSchema>;

export const PartAttributesCategorySchema = z.object({
  fields: z.array(PartAttributeFieldSchema),
});
export type PartAttributesCategorySchemaType = z.infer<typeof PartAttributesCategorySchema>;

export type ValidateAttributesResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; errors: Array<{ path: string; message: string }> };

export function validatePartAttributesAgainstSchema(
  attributes: Record<string, unknown> | null | undefined,
  categorySchema: unknown,
): ValidateAttributesResult {
  const schemaParse = PartAttributesCategorySchema.safeParse(categorySchema);
  if (!schemaParse.success) {
    return {
      ok: false,
      errors: [{ path: "$schema", message: "category attributesSchema is malformed" }],
    };
  }
  const attrs = attributes ?? {};
  const errors: Array<{ path: string; message: string }> = [];
  const cleaned: Record<string, unknown> = {};

  for (const field of schemaParse.data.fields) {
    const present = Object.prototype.hasOwnProperty.call(attrs, field.name);
    const value = (attrs as Record<string, unknown>)[field.name];

    if (!present || value === undefined || value === null || value === "") {
      if (field.required) {
        errors.push({ path: field.name, message: `${field.name} is required` });
      }
      continue;
    }

    switch (field.type) {
      case "enum": {
        const options =
          (field.enum ? enumRegistry[field.enum] : undefined) ?? field.enumValues ?? [];
        if (!options.length) {
          errors.push({ path: field.name, message: `unknown enum reference for ${field.name}` });
          break;
        }
        if (typeof value !== "string" || !options.includes(value)) {
          errors.push({
            path: field.name,
            message: `${field.name} must be one of ${options.join("|")}`,
          });
          break;
        }
        cleaned[field.name] = value;
        break;
      }
      case "string": {
        if (typeof value !== "string") {
          errors.push({ path: field.name, message: `${field.name} must be a string` });
          break;
        }
        if (field.maxLength && value.length > field.maxLength) {
          errors.push({
            path: field.name,
            message: `${field.name} exceeds maxLength ${field.maxLength}`,
          });
          break;
        }
        cleaned[field.name] = value;
        break;
      }
      case "number": {
        if (typeof value !== "number" || Number.isNaN(value)) {
          errors.push({ path: field.name, message: `${field.name} must be a number` });
          break;
        }
        if (field.min != null && value < field.min) {
          errors.push({ path: field.name, message: `${field.name} must be >= ${field.min}` });
          break;
        }
        if (field.max != null && value > field.max) {
          errors.push({ path: field.name, message: `${field.name} must be <= ${field.max}` });
          break;
        }
        cleaned[field.name] = value;
        break;
      }
      case "boolean": {
        if (typeof value !== "boolean") {
          errors.push({ path: field.name, message: `${field.name} must be a boolean` });
          break;
        }
        cleaned[field.name] = value;
        break;
      }
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, data: cleaned };
}
