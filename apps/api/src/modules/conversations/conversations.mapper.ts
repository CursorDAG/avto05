import type { Conversation, Listing, Message, User } from '@prisma/client';

export interface ConversationDtoOut {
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

export interface ChatMessageDtoOut {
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

export interface ConversationWithRelations extends Conversation {
  listing: Pick<Listing, 'id' | 'title' | 'shortId'> & {
    photos?: Array<{ url: string; thumbUrl: string }>;
  };
  buyer: Pick<User, 'id' | 'name' | 'avatarUrl'>;
  seller: Pick<User, 'id' | 'name' | 'avatarUrl'>;
  messages?: Pick<Message, 'body' | 'createdAt' | 'systemType'>[];
}

export function mapMessageDto(m: Message): ChatMessageDtoOut {
  return {
    id: m.id,
    conversationId: m.conversationId,
    authorId: m.authorId,
    body: m.body,
    attachmentUrls: m.attachmentUrls,
    systemType: m.systemType,
    flaggedPii: m.flaggedPii,
    readAt: m.readAt ? m.readAt.toISOString() : null,
    createdAt: m.createdAt.toISOString(),
  };
}

export function mapConversationDto(
  c: ConversationWithRelations,
  viewerId: string,
  unreadCount: number,
): ConversationDtoOut {
  const isBuyer = viewerId === c.buyerId;
  const counterpart = isBuyer ? c.seller : c.buyer;
  const lastMessage = c.messages?.[0];
  const cover = c.listing.photos?.[0]?.thumbUrl ?? c.listing.photos?.[0]?.url ?? null;
  return {
    id: c.id,
    listingId: c.listingId,
    listingTitle: c.listing.title,
    listingCoverUrl: cover,
    buyerId: c.buyerId,
    sellerId: c.sellerId,
    counterpartName: counterpart.name,
    counterpartAvatarUrl: counterpart.avatarUrl ?? null,
    lastMessagePreview: lastMessage ? lastMessage.body.slice(0, 200) : null,
    lastMessageAt: c.lastMessageAt ? c.lastMessageAt.toISOString() : null,
    unreadCount,
    closedAt: c.closedAt ? c.closedAt.toISOString() : null,
    createdAt: c.createdAt.toISOString(),
  };
}
