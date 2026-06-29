import { apiFetch } from "../api";

export interface ConversationListItem {
  id: string;
  listingId: string;
  listingTitle: string;
  listingCoverUrl: string | null;
  buyerId: string;
  sellerId: string;
  counterpartName: string;
  counterpartAvatarUrl: string | null;
  lastMessagePreview: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
  closedAt: string | null;
  createdAt: string;
}

export interface ChatMessageItem {
  id: string;
  conversationId: string;
  authorId: string;
  body: string;
  attachmentUrls: string[];
  systemType: string | null;
  flaggedPii: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface PageOf<T> {
  items: T[];
  page: { nextCursor: string | null; limit: number };
}

export type SendMessageBody = {
  body: string;
  attachmentUrls?: string[];
  clientMessageId?: string;
};

export type StartConversationResult = {
  conversationId: string;
  created: boolean;
};

function buildPageQuery(cursor?: string, limit?: number): string {
  const usp = new URLSearchParams();
  if (limit !== undefined) usp.set("limit", String(limit));
  if (cursor) usp.set("cursor", cursor);
  const s = usp.toString();
  return s ? `?${s}` : "";
}

export const chatApi = {
  listConversations(cursor?: string, limit = 20): Promise<PageOf<ConversationListItem>> {
    return apiFetch<PageOf<ConversationListItem>>(
      "GET",
      `/conversations${buildPageQuery(cursor, limit)}`,
    );
  },

  getConversation(id: string): Promise<ConversationListItem> {
    return apiFetch<ConversationListItem>("GET", `/conversations/${encodeURIComponent(id)}`);
  },

  getMessages(conversationId: string, cursor?: string, limit = 30): Promise<PageOf<ChatMessageItem>> {
    return apiFetch<PageOf<ChatMessageItem>>(
      "GET",
      `/conversations/${encodeURIComponent(conversationId)}/messages${buildPageQuery(cursor, limit)}`,
    );
  },

  sendMessage(conversationId: string, body: SendMessageBody): Promise<ChatMessageItem> {
    return apiFetch<ChatMessageItem>(
      "POST",
      `/conversations/${encodeURIComponent(conversationId)}/messages`,
      body,
    );
  },

  markRead(conversationId: string): Promise<{ unreadCount: 0 }> {
    return apiFetch<{ unreadCount: 0 }>(
      "POST",
      `/conversations/${encodeURIComponent(conversationId)}/read`,
      {},
    );
  },

  ensureConversation(listingId: string): Promise<StartConversationResult> {
    return apiFetch<StartConversationResult>("POST", "/conversations/start", { listingId });
  },
};
