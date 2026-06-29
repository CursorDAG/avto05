// [track-G] Расширения для трека G (chat). Базовые DTO живут в chat.ts.
// Здесь — только то, что добавляется треком G:
// - clientMessageId для идемпотентности отправки
// - flaggedPii в MessageDto (не ломаем chat.ts: вычисляется и возвращается доп.полем)
// - Conversation report request

import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";

import { Id } from "./common.js";

extendZodWithOpenApi(z);

export const ClientMessageId = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9_\-]+$/, "Только латиница, цифры, _ и -.")
  .openapi({
    description:
      "Клиентский id сообщения для идемпотентности отправки. Сервер дедуплицирует за TTL.",
    example: "01HX8R2Q5N0001",
  });

export const SendChatMessageRequest = z
  .object({
    body: z.string().min(1).max(4000),
    attachmentUrls: z.array(z.string().url()).max(5).optional(),
    clientMessageId: ClientMessageId.optional(),
  })
  .openapi("SendChatMessageRequest");

export const ChatMessageDto = z
  .object({
    id: Id,
    conversationId: Id,
    authorId: Id,
    body: z.string(),
    attachmentUrls: z.array(z.string().url()),
    systemType: z.string().nullable(),
    flaggedPii: z.boolean(),
    readAt: z.string().datetime({ offset: true }).nullable(),
    createdAt: z.string().datetime({ offset: true }),
  })
  .openapi("ChatMessageDto");

export const ReportConversationReason = z.enum([
  "SPAM",
  "FRAUD",
  "INSULT",
  "PII_REQUEST",
  "OFFTOP",
  "OTHER",
]);
export type ReportConversationReason = z.infer<typeof ReportConversationReason>;

export const ReportConversationRequest = z
  .object({
    reason: ReportConversationReason,
    comment: z.string().max(2000).optional(),
    messageId: Id.optional(),
  })
  .openapi("ReportConversationRequest");

export const ReportConversationResponse = z
  .object({ id: Id, status: z.literal("OPEN") })
  .openapi("ReportConversationResponse");

export const TypingEvent = z
  .object({ conversationId: Id, isTyping: z.boolean() })
  .openapi("TypingEvent");
