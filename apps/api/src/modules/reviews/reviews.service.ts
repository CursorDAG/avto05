import { Prisma, type Review } from '@avto05/db';
import type {
  CreateReviewRequest as CreateReviewRequestSchema,
  RatingSummaryDto as RatingSummaryDtoSchema,
  ReplyToReviewRequest as ReplyToReviewRequestSchema,
} from '@avto05/validators';
import { NOTIFICATION_DOMAIN_EVENT, type NotificationDomainEvent } from '@avto05/validators';
import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { z } from 'zod';

import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';

import {
  ReviewEligibilityError,
  assertNotSelfReview,
  determineReviewType,
  nextStatusOnCreate,
} from './eligibility.js';
import { recalcUserRating } from './rating.js';
import { ReviewQueueService } from './review-queue.service.js';
import { ReviewsConfigService } from './reviews-config.service.js';
import { mapReviewToDto, type ReviewWithAuthor } from './reviews.mapper.js';

const STAFF_ROLES = new Set(['MODERATOR', 'ADMIN', 'SUPERADMIN']);
const LIST_LIMIT_DEFAULT = 20;
const LIST_LIMIT_MAX = 100;

type CreateReviewInput = z.infer<typeof CreateReviewRequestSchema>;
type ReplyToReviewInput = z.infer<typeof ReplyToReviewRequestSchema>;
type RatingSummary = z.infer<typeof RatingSummaryDtoSchema>;

export interface ListReviewsParams {
  cursor?: string;
  limit?: number;
  type?: Review['type'];
  status?: Review['status'];
}

@Injectable()
export class ReviewsService {
  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    private readonly prisma: PrismaService,
    private readonly config: ReviewsConfigService,
    private readonly queue: ReviewQueueService,
    private readonly events: EventEmitter2,
  ) {}

  async listForUser(
    targetUserId: string,
    viewer: AuthenticatedUser | undefined,
    params: ListReviewsParams,
  ): Promise<{ items: ReturnType<typeof mapReviewToDto>[]; nextCursor: string | null }> {
    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true },
    });
    if (!target) throw new NotFoundException('Пользователь не найден.');

    const isOwner = viewer?.id === targetUserId;
    const isStaff = viewer ? STAFF_ROLES.has(viewer.role) : false;

    const status = params.status ?? (isOwner || isStaff ? undefined : 'APPROVED');
    if (params.status && !isOwner && !isStaff && params.status !== 'APPROVED') {
      throw new ForbiddenException('Доступ к статусу запрещён.');
    }

    const take = clampLimit(params.limit);
    const where: Prisma.ReviewWhereInput = {
      targetUserId,
      ...(status ? { status } : {}),
      ...(params.type ? { type: params.type } : {}),
    };

    const rows = await this.prisma.review.findMany({
      where,
      include: { author: { select: { id: true, name: true, avatarUrl: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > take;
    const slice = hasMore ? rows.slice(0, take) : rows;
    return {
      items: slice.map((r) => mapReviewToDto(this.env, r as ReviewWithAuthor)),
      nextCursor: hasMore ? slice[slice.length - 1]!.id : null,
    };
  }

  async create(
    author: AuthenticatedUser,
    targetUserId: string,
    input: CreateReviewInput,
  ): Promise<ReturnType<typeof mapReviewToDto>> {
    assertNotSelfReview(author.id, targetUserId);

    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true },
    });
    if (!target) {
      throw new NotFoundException('Пользователь не найден.');
    }

    let type: Review['type'] = 'BUYER_TO_SELLER';
    let conversationId: string | null = null;

    if (input.conversationId) {
      const conv = await this.prisma.conversation.findUnique({
        where: { id: input.conversationId },
        select: { id: true, buyerId: true, sellerId: true },
      });
      if (!conv) {
        throw new NotFoundException('Диалог не найден.');
      }
      if (conv.buyerId !== author.id && conv.sellerId !== author.id) {
        throw new ForbiddenException('Только участник диалога может оставить отзыв.');
      }
      try {
        type = determineReviewType(author.id, targetUserId, conv);
      } catch (err) {
        if (err instanceof ReviewEligibilityError) {
          throw new ConflictException({
            code: err.code,
            message: err.message,
          });
        }
        throw err;
      }
      conversationId = conv.id;
    } else {
      // Без conversationId BUYER_TO_SELLER требует факта взаимодействия —
      // хотя бы один любой Conversation между автором и target.
      const any = await this.prisma.conversation.findFirst({
        where: {
          OR: [
            { buyerId: author.id, sellerId: targetUserId },
            { sellerId: author.id, buyerId: targetUserId },
          ],
        },
        select: { id: true, buyerId: true, sellerId: true },
      });
      if (!any) {
        throw new ConflictException({
          code: 'conversation_required_for_buyer_review',
          message:
            'Чтобы оставить отзыв, необходимо иметь хотя бы один диалог с продавцом.',
        });
      }
      type = determineReviewType(author.id, targetUserId, any);
      // conversationId намеренно остаётся null — отзыв «без привязки», уникальность по (authorId, null)
      // в Postgres работает только для NOT NULL, поэтому проверим вручную:
      const existing = await this.prisma.review.findFirst({
        where: { authorId: author.id, targetUserId, conversationId: null },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException({
          code: 'duplicate_review',
          message: 'Вы уже оставляли отзыв этому пользователю.',
        });
      }
    }

    const requireApproval = await this.config.requireApproval();
    const status = nextStatusOnCreate(requireApproval);

    let created: ReviewWithAuthor;
    try {
      created = (await this.prisma.review.create({
        data: {
          authorId: author.id,
          targetUserId,
          conversationId,
          rating: input.rating,
          text: input.text,
          type,
          status,
        },
        include: { author: { select: { id: true, name: true, avatarUrl: true } } },
      })) as ReviewWithAuthor;
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException({
          code: 'duplicate_review',
          message: 'Вы уже оставляли отзыв в рамках этого диалога.',
        });
      }
      throw err;
    }

    const reviewCreatedEvent: NotificationDomainEvent = {
      type: 'review.created',
      payload: {
        reviewId: created.id,
        authorId: created.authorId,
        authorName: created.author.name,
        targetUserId: created.targetUserId,
        rating: created.rating,
        type: created.type,
        ...(created.conversationId ? { conversationId: created.conversationId } : {}),
        createdAt: created.createdAt.toISOString(),
      },
    };
    this.events.emit(NOTIFICATION_DOMAIN_EVENT, reviewCreatedEvent);

    if (status === 'APPROVED') {
      await this.queue.emitRatingRecalc({
        reviewId: created.id,
        targetUserId: created.targetUserId,
        reason: 'APPROVED',
      });
    }

    return mapReviewToDto(this.env, created);
  }

  async replyTo(
    viewer: AuthenticatedUser,
    reviewId: string,
    input: ReplyToReviewInput,
  ): Promise<ReturnType<typeof mapReviewToDto>> {
    const existing = await this.prisma.review.findUnique({
      where: { id: reviewId },
      select: {
        id: true,
        targetUserId: true,
        status: true,
      },
    });
    if (!existing) {
      throw new NotFoundException('Отзыв не найден.');
    }

    const isOwner = viewer.id === existing.targetUserId;
    const isStaff = STAFF_ROLES.has(viewer.role);
    if (!isOwner && !isStaff) {
      throw new ForbiddenException('Отвечать на отзыв может только адресат отзыва.');
    }

    if (existing.status === 'REJECTED') {
      throw new ConflictException({
        code: 'review_rejected',
        message: 'Нельзя отвечать на отклонённый отзыв.',
      });
    }

    const updated = (await this.prisma.review.update({
      where: { id: reviewId },
      data: { reply: input.text, repliedAt: new Date() },
      include: { author: { select: { id: true, name: true, avatarUrl: true } } },
    })) as ReviewWithAuthor;

    return mapReviewToDto(this.env, updated);
  }

  async getRatingSummary(targetUserId: string): Promise<RatingSummary> {
    const rows = await this.prisma.review.groupBy({
      by: ['rating'],
      where: { targetUserId, status: 'APPROVED' },
      _count: { _all: true },
    });
    const distribution: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
    let count = 0;
    let sum = 0;
    for (const row of rows) {
      const c = row._count._all;
      distribution[String(row.rating)] = c;
      count += c;
      sum += row.rating * c;
    }
    const average = count === 0 ? 0 : Math.round((sum / count) * 100) / 100;
    return { average, count, distribution };
  }

  // Вызывается из inline/worker при reason=APPROVED, а также синхронно
  // при модерации, если очередь недоступна.
  async recalcRating(targetUserId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await recalcUserRating(tx, targetUserId);
    });
  }
}

function clampLimit(limit: number | undefined): number {
  if (!limit || !Number.isFinite(limit) || limit <= 0) return LIST_LIMIT_DEFAULT;
  return Math.min(LIST_LIMIT_MAX, Math.max(1, Math.floor(limit)));
}
