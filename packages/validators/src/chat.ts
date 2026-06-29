import { z } from "zod";
import { DateTime, Id, PageOf } from "./common.js";

export const ConversationDto = z
  .object({
    id: Id,
    listingId: Id,
    listingTitle: z.string(),
    listingCoverUrl: z.string().url().nullable(),
    buyerId: Id,
    sellerId: Id,
    counterpartName: z.string(),
    counterpartAvatarUrl: z.string().url().nullable(),
    lastMessagePreview: z.string().nullable(),
    lastMessageAt: DateTime.nullable(),
    unreadCount: z.number().int().nonnegative(),
    closedAt: DateTime.nullable(),
    createdAt: DateTime,
  })
  .openapi("ConversationDto");

export const ConversationListResponse = PageOf(ConversationDto).openapi(
  "ConversationListResponse",
);

export const MessageDto = z
  .object({
    id: Id,
    conversationId: Id,
    authorId: Id,
    body: z.string(),
    attachmentUrls: z.array(z.string().url()),
    systemType: z.string().nullable(),
    readAt: DateTime.nullable(),
    createdAt: DateTime,
  })
  .openapi("MessageDto");

export const MessageListResponse = PageOf(MessageDto).openapi("MessageListResponse");

export const SendMessageRequest = z
  .object({
    body: z.string().min(1).max(4000),
    attachmentUrls: z.array(z.string().url()).max(5).optional(),
  })
  .openapi("SendMessageRequest");

export const StartConversationRequest = z
  .object({ listingId: Id })
  .openapi("StartConversationRequest");

export const StartConversationResponse = z
  .object({ conversationId: Id, created: z.boolean() })
  .openapi("StartConversationResponse");

export const ReadConversationResponse = z
  .object({ unreadCount: z.literal(0) })
  .openapi("ReadConversationResponse");
