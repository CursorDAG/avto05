import type { Prisma } from '@avto05/db';
import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';

import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';

import { ReviewQueueService } from './review-queue.service.js';
import { mapReviewToDto, type ReviewWithAuthor } from './reviews.mapper.js';

@Injectable()
export class ModReviewsService {
  private readonly logger = new Logger(ModReviewsService.name);

  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    private readonly prisma: PrismaService,
    private readonly queue: ReviewQueueService,
  ) {}

  async list(
    status: 'PENDING' | 'APPROVED' | 'REJECTED' = 'PENDING',
    cursor: string | undefined,
    limit: number,
  ): Promise<{ items: ReturnType<typeof mapReviewToDto>[]; nextCursor: string | null }> {
    const take = Math.min(100, Math.max(1, Math.floor(limit || 20)));
    const where: Prisma.ReviewWhereInput = { status };
    const rows = await this.prisma.review.findMany({
      where,
      include: { author: { select: { id: true, name: true, avatarUrl: true } } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const hasMore = rows.length > take;
    const slice = hasMore ? rows.slice(0, take) : rows;
    return {
      items: slice.map((r) => mapReviewToDto(this.env, r as ReviewWithAuthor)),
      nextCursor: hasMore ? slice[slice.length - 1]!.id : null,
    };
  }

  async approve(actor: AuthenticatedUser, reviewId: string): Promise<{ ok: true }> {
    const review = await this.prisma.review.findUnique({
      where: { id: reviewId },
      select: { id: true, status: true, targetUserId: true },
    });
    if (!review) throw new NotFoundException('Отзыв не найден.');
    if (review.status !== 'PENDING') {
      throw new ConflictException(`Нельзя одобрить отзыв в статусе ${review.status}.`);
    }
    await this.prisma.review.update({
      where: { id: reviewId },
      data: { status: 'APPROVED' },
    });
    this.logger.log(`review ${reviewId} approved by ${actor.id}`);
    await this.queue.emitRatingRecalc({
      reviewId,
      targetUserId: review.targetUserId,
      reason: 'APPROVED',
    });
    return { ok: true };
  }

  async reject(
    actor: AuthenticatedUser,
    reviewId: string,
    _reason: string,
  ): Promise<{ ok: true }> {
    const review = await this.prisma.review.findUnique({
      where: { id: reviewId },
      select: { id: true, status: true, targetUserId: true },
    });
    if (!review) throw new NotFoundException('Отзыв не найден.');
    if (review.status === 'REJECTED') return { ok: true };
    const wasApproved = review.status === 'APPROVED';
    await this.prisma.review.update({
      where: { id: reviewId },
      data: { status: 'REJECTED' },
    });
    this.logger.log(`review ${reviewId} rejected by ${actor.id} prevStatus=${review.status}`);
    if (wasApproved) {
      await this.queue.emitRatingRecalc({
        reviewId,
        targetUserId: review.targetUserId,
        reason: 'REJECTED',
      });
    }
    return { ok: true };
  }
}
