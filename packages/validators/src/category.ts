// [track-P] Category foundation. Endpoints `/categories/*` обслуживают
// дерево категорий и динамическую JSON Schema для атрибутов объявления.
// CategoryDto (плоский ряд из БД) уже описан в catalog.ts и переиспользуется.

import { z } from "zod";

import { CategoryDto } from "./catalog.js";

const CategorySlug = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9-]*$/, "только нижний регистр, цифры и дефисы")
  .openapi({
    description: "URL-friendly идентификатор категории.",
    example: "cars-used",
  });

export const CategorySlugParam = z
  .object({ slug: CategorySlug })
  .openapi({ param: { name: "slug", in: "path" } });

// Упрощённый Zod для JSON Schema (draft-07) properties: в Phase 3 поддерживаем
// только то, что реально нужно динамической форме объявления.
// Строгое соответствие draft-07 не требуется — клиент рендерит только эти поля.
const JsonSchemaPrimitiveType = z.enum(["string", "number", "integer", "boolean"]);

const JsonSchemaProperty = z
  .object({
    type: JsonSchemaPrimitiveType,
    title: z.string().optional(),
    description: z.string().optional(),
    enum: z.array(z.union([z.string(), z.number(), z.boolean()])).optional(),
    minimum: z.number().optional(),
    maximum: z.number().optional(),
    minLength: z.number().int().nonnegative().optional(),
    maxLength: z.number().int().nonnegative().optional(),
    pattern: z.string().optional(),
    default: z.union([z.string(), z.number(), z.boolean(), z.null()]).optional(),
  })
  .openapi("CategoryJsonSchemaProperty");

export const CategoryJsonSchema = z
  .object({
    type: z.literal("object"),
    properties: z.record(JsonSchemaProperty).default({}),
    required: z.array(z.string()).optional(),
  })
  .openapi("CategoryJsonSchema", {
    description:
      "JSON Schema (draft-07, упрощённая) описания динамических атрибутов категории.",
  });

// Узел дерева категорий: тот же набор полей, что и CategoryDto, плюс children.
// Используем z.lazy для рекурсии — TypeScript-тип объявляем явно.
export interface CategoryNodeShape extends z.infer<typeof CategoryDto> {
  children: CategoryNodeShape[];
}

export const CategoryNode: z.ZodType<CategoryNodeShape> = CategoryDto.extend({
  children: z
    .lazy(() => z.array(CategoryNode))
    .openapi({ type: "array", items: { $ref: "#/components/schemas/CategoryNode" } }),
}).openapi("CategoryNode");

export const CategoryTreeResponse = z
  .object({ items: z.array(CategoryNode) })
  .openapi("CategoryTreeResponse");

export const CategoryTreeQuery = z
  .object({
    // z.coerce.boolean() превращает строку "false" в true — используем явный union.
    includeInactive: z
      .union([z.boolean(), z.enum(["true", "false"])])
      .transform((v) => v === true || v === "true")
      .optional()
      .openapi({ description: "Включить категории с isActive=false. Только для админов." }),
  })
  .openapi("CategoryTreeQuery");

export const CategoryDetailDto = CategoryDto.extend({
  attributesSchema: CategoryJsonSchema,
}).openapi("CategoryDetailDto");

export const CategoryDetailResponse = z
  .object({ category: CategoryDetailDto })
  .openapi("CategoryDetailResponse");

export const CategorySchemaResponse = z
  .object({
    slug: CategorySlug,
    schema: CategoryJsonSchema,
  })
  .openapi("CategorySchemaResponse");

export { CategorySlug };
