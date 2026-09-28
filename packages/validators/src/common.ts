import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);

export const Id = z.string().min(1).max(64).openapi({
  description: "Идентификатор (cuid2 24 символа), либо публичный shortId.",
  example: "ckv9w4r2c0000hk3l8z7x9b7m",
});

export const ShortId = z
  .string()
  .regex(/^[A-Z0-9]{6,12}$/i)
  .openapi({ description: "Публичный короткий ID объявления.", example: "AV5K9Q" });

export const DateTime = z.string().datetime({ offset: true }).openapi({
  description: "ISO-8601 UTC.",
  example: "2026-04-29T10:00:00.000Z",
});

export const Money = z
  .string()
  .regex(/^\d+(\.\d{1,2})?$/)
  .openapi({
    description: "Денежная сумма как строка (Decimal(14,2)).",
    example: "1250000.00",
  });

export const Email = z.string().email().max(254).openapi({ example: "user@example.ru" });

export const Phone = z
  .string()
  .regex(/^\+?[1-9]\d{6,14}$/)
  .openapi({ description: "E.164 без пробелов.", example: "+79280000000" });

export const Password = z
  .string()
  .min(8)
  .max(128)
  .openapi({ description: "Не менее 8 символов; проверка zxcvbn + breached list — на сервере." });

export const CaptchaToken = z
  .string()
  .min(1)
  .max(2048)
  .openapi({ description: "Одноразовый пропуск из POST /auth/captcha/verify." });

export const Cursor = z.string().min(1).max(512).optional();

export const PaginationQuery = z
  .object({
    cursor: Cursor,
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .openapi("PaginationQuery");

export const PaginationMeta = z
  .object({
    nextCursor: z.string().nullable(),
    limit: z.number().int(),
  })
  .openapi("PaginationMeta");

export const PageOf = <T extends z.ZodTypeAny>(item: T) =>
  z.object({
    items: z.array(item),
    page: PaginationMeta,
  });

export const ProblemJsonError = z
  .object({
    path: z.string(),
    code: z.string(),
    message: z.string(),
  })
  .openapi("ProblemJsonError");

export const ProblemJson = z
  .object({
    type: z.string().url().openapi({ example: "https://avto05.ru/errors/validation" }),
    title: z.string(),
    status: z.number().int().min(100).max(599),
    detail: z.string().optional(),
    instance: z.string().optional(),
    errors: z.array(ProblemJsonError).optional(),
  })
  .openapi("ProblemJson", { description: "RFC 7807 Problem+JSON." });

export const Empty = z.object({}).openapi("Empty");

export const Ok = z.object({ ok: z.literal(true) }).openapi("Ok");

export const IdResponse = z.object({ id: Id }).openapi("IdResponse");
