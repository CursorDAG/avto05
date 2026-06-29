import { NOTIFICATION_DOMAIN_EVENT, type NotificationDomainEvent } from '@avto05/validators';
import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Conversation, Prisma } from '@prisma/client';
import type { Redis } from 'ioredis';

import { BadRequest, Conflict, Forbidden, NotFound, TooManyRequests } from '../../common/exceptions/http-problem.js';
import { REDIS } from '../../common/redis/redis.module.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';
import { ChatGateway } from '../chat/chat.gateway.js';
import { PrismaService } from '../prisma/prisma.service.js';

import {
  mapConversationDto,
  mapMessageDto,
  type ChatMessageDtoOut,
  type ConversationDtoOut,
  type ConversationWithRelations,
} from './conversations.mapper.js';
import { PiiDetectorService } from './pii-detector.service.js';

interface SendMessageInput {
  body: string;
  attachmentUrls?: string[];
  clientMessageId?: string;
}

interface ReportInput {
  reason: string;
  comment?: string;
  messageId?: string;
}

const CONVERSATION_INCLUDE = {
  listing: {
    select: {
      id: true,
      title: true,
      shortId: true,
      photos: {
        orderBy: { sortOrder: 'asc' },
        take: 1,
        select: { url: true, thumbUrl: true },
      },
    },
  },
  buyer: { select: { id: true, name: true, avatarUrl: true } },
  seller: { select: { id: true, name: true, avatarUrl: true } },
  messages: {
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: { body: true, createdAt: true, systemType: true },
  },
} as const satisfies Prisma.ConversationInclude;

@Injectable()
export class ConversationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pii: PiiDetectorService,
    private readonly gateway: ChatGateway,
    private readonly events: EventEmitter2,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(ENV) private readonly env: AppEnv,
  ) {}

  async listForUser(
    userId: string,
    cursor: string | undefined,
    limit: number,
  ): Promise<{ items: ConversationDtoOut[]; nextCursor: string | null }> {
    const take = Math.min(Math.max(limit, 1), 100);
    const rows = await this.prisma.conversation.findMany({
      where: { OR: [{ buyerId: userId }, { sellerId: userId }] },
      orderBy: [{ lastMessageAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: CONVERSATION_INCLUDE,
    });

    const slice = rows.slice(0, take);
    const unreadByConvId = await this.computeUnreadCounts(
      userId,
      slice.map((r) => r.id),
    );
    const items = slice.map((c) =>
      mapConversationDto(
        c as unknown as ConversationWithRelations,
        userId,
        unreadByConvId.get(c.id) ?? 0,
      ),
    );
    const nextCursor = rows.length > take ? slice[slice.length - 1]!.id : null;
    return { items, nextCursor };
  }

  async getOne(userId: string, id: string): Promise<ConversationDtoOut> {
    const c = await this.prisma.conversation.findUnique({
      where: { id },
      include: CONVERSATION_INCLUDE,
    });
    if (!c) throw NotFound('Диалог не найден.');
    this.assertParticipant(c, userId);
    const unread = await this.computeUnreadCount(userId, c.id, c.buyerId === userId);
    return mapConversationDto(
      c as unknown as ConversationWithRelations,
      userId,
      unread,
    );
  }

  async listMessages(
    userId: string,
    conversationId: string,
    cursor: string | undefined,
    limit: number,
  ): Promise<{ items: ChatMessageDtoOut[]; nextCursor: string | null }> {
    const c = await this.requireParticipantConversation(userId, conversationId);
    const take = Math.min(Math.max(limit, 1), 100);
    const rows = await this.prisma.message.findMany({
      where: { conversationId: c.id, deletedAt: null },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const slice = rows.slice(0, take);
    const items = slice.map((m) => mapMessageDto(m));
    const nextCursor = rows.length > take ? slice[slice.length - 1]!.id : null;
    return { items, nextCursor };
  }

  async start(
    userId: string,
    listingId: string,
  ): Promise<{ conversationId: string; created: boolean }> {
    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      select: { id: true, authorId: true, status: true, deletedAt: true },
    });
    if (!listing || listing.deletedAt) throw NotFound('Объявление не найдено.');
    if (listing.authorId === userId) {
      throw BadRequest('Нельзя начать диалог по собственному объявлению.', {
        code: 'self_conversation',
      });
    }
    if (listing.status !== 'PUBLISHED') {
      throw BadRequest('Диалог можно начать только по опубликованному объявлению.', {
        code: 'listing_not_published',
      });
    }
    const existing = await this.prisma.conversation.findUnique({
      where: { listingId_buyerId: { listingId: listing.id, buyerId: userId } },
      select: { id: true },
    });
    if (existing) return { conversationId: existing.id, created: false };

    const created = await this.prisma.conversation.create({
      data: {
        listingId: listing.id,
        buyerId: userId,
        sellerId: listing.authorId,
      },
      select: { id: true, buyerId: true, sellerId: true },
    });
    this.gateway.emitConversationUpdated(
      [created.buyerId, created.sellerId],
      { conversationId: created.id, kind: 'created' },
    );
    return { conversationId: created.id, created: true };
  }

  async sendMessage(
    userId: string,
    conversationId: string,
    input: SendMessageInput,
  ): Promise<ChatMessageDtoOut> {
    const c = await this.requireParticipantConversation(userId, conversationId);
    if (c.closedAt) {
      throw BadRequest('Диалог закрыт.', { code: 'conversation_closed' });
    }

    if (input.clientMessageId) {
      const dup = await this.lookupIdempotent(userId, input.clientMessageId);
      if (dup) {
        const existing = await this.prisma.message.findUnique({ where: { id: dup } });
        if (existing) return mapMessageDto(existing);
      }
    }

    const recipientId = c.buyerId === userId ? c.sellerId : c.buyerId;

    const total = await this.prisma.message.count({
      where: { conversationId: c.id, authorId: userId, deletedAt: null },
    });
    const isFirstMessage = total === 0;

    if (!isFirstMessage) {
      await this.assertReplyLimit(c.id, userId, recipientId);
    }

    const piiHit = this.pii.hasPii(input.body);

    const created = await this.prisma.$transaction(async (tx) => {
      const m = await tx.message.create({
        data: {
          conversationId: c.id,
          authorId: userId,
          body: input.body,
          attachmentUrls: input.attachmentUrls ?? [],
          flaggedPii: piiHit,
        },
      });
      await tx.conversation.update({
        where: { id: c.id },
        data: { lastMessageAt: m.createdAt },
      });
      return m;
    });

    if (input.clientMessageId) {
      await this.storeIdempotent(userId, input.clientMessageId, created.id);
    }

    const dto = mapMessageDto(created);
    this.gateway.emitMessageNew(c.id, [recipientId], dto);
    this.gateway.emitConversationUpdated([c.buyerId, c.sellerId], {
      conversationId: c.id,
      kind: 'message',
      lastMessageAt: created.createdAt.toISOString(),
    });
    const domainEvent: NotificationDomainEvent = {
      type: 'chat.message.created',
      payload: {
        conversationId: c.id,
        messageId: created.id,
        senderId: userId,
        recipientId,
        body: created.body,
        createdAt: created.createdAt.toISOString(),
        flaggedPii: dto.flaggedPii,
      },
    };
    this.events.emit(NOTIFICATION_DOMAIN_EVENT, domainEvent);
    return dto;
  }

  async markRead(userId: string, conversationId: string): Promise<{ unreadCount: 0 }> {
    const c = await this.requireParticipantConversation(userId, conversationId);
    const counterpartId = c.buyerId === userId ? c.sellerId : c.buyerId;
    const now = new Date();
    await this.prisma.message.updateMany({
      where: {
        conversationId: c.id,
        authorId: counterpartId,
        readAt: null,
        deletedAt: null,
      },
      data: { readAt: now },
    });
    this.gateway.emitMessageRead(c.id, [counterpartId], {
      conversationId: c.id,
      readerId: userId,
      readAt: now.toISOString(),
    });
    return { unreadCount: 0 };
  }

  async report(
    userId: string,
    conversationId: string,
    input: ReportInput,
  ): Promise<{ id: string; status: 'OPEN' }> {
    const c = await this.requireParticipantConversation(userId, conversationId);
    if (input.messageId) {
      const m = await this.prisma.message.findUnique({
        where: { id: input.messageId },
        select: { conversationId: true },
      });
      if (!m || m.conversationId !== c.id) {
        throw BadRequest('Сообщение не относится к диалогу.', {
          code: 'message_mismatch',
        });
      }
    }
    const targetType = input.messageId ? 'MESSAGE' : 'CONVERSATION';
    const targetId = input.messageId ?? c.id;
    const existing = await this.prisma.report.findFirst({
      where: {
        reporterId: userId,
        targetType,
        targetId,
        status: { in: ['OPEN', 'IN_REVIEW'] },
      },
      select: { id: true },
    });
    if (existing) {
      throw Conflict('Жалоба уже подана и рассматривается.', {
        code: 'report_exists',
      });
    }
    const report = await this.prisma.report.create({
      data: {
        reporterId: userId,
        targetType,
        targetId,
        reason: input.reason,
        comment: input.comment ?? null,
      },
      select: { id: true, status: true },
    });
    return { id: report.id, status: 'OPEN' };
  }

  private async requireParticipantConversation(
    userId: string,
    id: string,
  ): Promise<Conversation> {
    const c = await this.prisma.conversation.findUnique({ where: { id } });
    if (!c) throw NotFound('Диалог не найден.');
    this.assertParticipant(c, userId);
    return c;
  }

  private assertParticipant(
    c: { buyerId: string; sellerId: string },
    userId: string,
  ): void {
    if (c.buyerId !== userId && c.sellerId !== userId) {
      throw Forbidden('Нет доступа к диалогу.', { code: 'not_participant' });
    }
  }

  private async assertReplyLimit(
    conversationId: string,
    authorId: string,
    counterpartId: string,
  ): Promise<void> {
    const lastReply = await this.prisma.message.findFirst({
      where: { conversationId, authorId: counterpartId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    const since = lastReply?.createdAt;
    const sentByAuthor = await this.prisma.message.count({
      where: {
        conversationId,
        authorId,
        deletedAt: null,
        ...(since ? { createdAt: { gt: since } } : {}),
      },
    });
    const limit = this.env.CHAT_MESSAGES_BEFORE_REPLY;
    if (sentByAuthor >= limit) {
      throw TooManyRequests(
        `Нельзя отправить более ${limit} сообщений подряд без ответа собеседника.`,
        { code: 'reply_limit_exceeded' },
      );
    }
  }

  private idempotentKey(userId: string, clientMessageId: string): string {
    return `chat:idem:${userId}:${clientMessageId}`;
  }

  private async lookupIdempotent(
    userId: string,
    clientMessageId: string,
  ): Promise<string | null> {
    return this.redis.get(this.idempotentKey(userId, clientMessageId));
  }

  private async storeIdempotent(
    userId: string,
    clientMessageId: string,
    messageId: string,
  ): Promise<void> {
    await this.redis.set(
      this.idempotentKey(userId, clientMessageId),
      messageId,
      'EX',
      this.env.CHAT_IDEMPOTENCY_TTL_SECONDS,
    );
  }

  private async computeUnreadCount(
    _userId: string,
    conversationId: string,
    isBuyer: boolean,
  ): Promise<number> {
    const counterpartField = isBuyer ? 'sellerId' : 'buyerId';
    const c = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { buyerId: true, sellerId: true },
    });
    if (!c) return 0;
    const counterpartId = c[counterpartField];
    return this.prisma.message.count({
      where: {
        conversationId,
        authorId: counterpartId,
        readAt: null,
        deletedAt: null,
      },
    });
  }

  private async computeUnreadCounts(
    userId: string,
    conversationIds: string[],
  ): Promise<Map<string, number>> {
    if (conversationIds.length === 0) return new Map();
    const rows = await this.prisma.message.groupBy({
      by: ['conversationId'],
      where: {
        conversationId: { in: conversationIds },
        readAt: null,
        deletedAt: null,
        NOT: { authorId: userId },
      },
      _count: { _all: true },
    });
    const map = new Map<string, number>();
    for (const r of rows) {
      map.set(r.conversationId, r._count._all);
    }
    return map;
  }

  async findExisting(
    userId: string,
    listingId: string,
  ): Promise<string | null> {
    const c = await this.prisma.conversation.findUnique({
      where: { listingId_buyerId: { listingId, buyerId: userId } },
      select: { id: true },
    });
    return c?.id ?? null;
  }
}
