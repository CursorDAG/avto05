import {
  CreateReviewRequest,
  ReplyToReviewRequest,
  ReviewListQuery,
  UserPublicWithTrust as UserPublicWithTrustSchema,
} from '@avto05/validators';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { z } from 'zod';

import { OptionalJwtAuthGuard } from '../../common/auth/optional-jwt.guard.js';
import { Public } from '../../common/auth/public.decorator.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator.js';
import { NotFound } from '../../common/exceptions/http-problem.js';
import { zodPipe } from '../../common/pipes/zod-validation.pipe.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { resolveAvatarUrl } from '../users/users.dto.js';

import { BadgesService } from './badges.service.js';
import { ReviewsService } from './reviews.service.js';

const ReviewListQueryPipe = zodPipe(ReviewListQuery);
const CreateReviewPipe = zodPipe(CreateReviewRequest);
const ReplyToReviewPipe = zodPipe(ReplyToReviewRequest);

@Controller('users')
export class ReviewsController {
  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    private readonly prisma: PrismaService,
    private readonly reviews: ReviewsService,
    private readonly badges: BadgesService,
  ) {}

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get(':id')
  async getProfile(
    @Param('id') userId: string,
  ): Promise<z.infer<typeof UserPublicWithTrustSchema>> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        avatarUrl: true,
        rating: true,
        reviewsCount: true,
        isDealer: true,
        region: true,
        city: true,
        createdAt: true,
        // [track-W14] dealer-type-badge — отдаём активный type, чтобы SellerPage
        // мог показать бейдж без второго запроса. Поле опциональное.
        dealerProfile: { select: { type: true, status: true } },
      },
    });
    if (!user) throw NotFound('Пользователь не найден.', { code: 'user_not_found' });

    const [badges, ratingSummary] = await Promise.all([
      this.badges.forUser(userId),
      this.reviews.getRatingSummary(userId),
    ]);

    const dealerType =
      user.dealerProfile && user.dealerProfile.status === 'ACTIVE'
        ? user.dealerProfile.type
        : null;

    return {
      id: user.id,
      name: user.name,
      avatarUrl: resolveAvatarUrl(this.env, user.avatarUrl),
      rating: user.rating,
      reviewsCount: user.reviewsCount,
      isDealer: user.isDealer,
      region: user.region,
      city: user.city,
      createdAt: user.createdAt.toISOString(),
      badges,
      ratingSummary,
      dealerType,
    };
  }

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get(':id/reviews')
  async list(
    @Param('id') userId: string,
    @CurrentUser() viewer: AuthenticatedUser | undefined,
    @Query(ReviewListQueryPipe)
    query: { cursor?: string; limit: number; type?: 'BUYER_TO_SELLER' | 'SELLER_TO_BUYER'; status?: 'PENDING' | 'APPROVED' | 'REJECTED' },
  ) {
    const page = await this.reviews.listForUser(userId, viewer, {
      cursor: query.cursor,
      limit: query.limit,
      type: query.type,
      status: query.status,
    });
    return {
      items: page.items,
      page: { nextCursor: page.nextCursor, limit: query.limit },
    };
  }

  @Post(':id/reviews')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 5, ttl: 60 * 60 * 1000 } })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') targetUserId: string,
    @Body(CreateReviewPipe) body: unknown,
  ) {
    return this.reviews.create(user, targetUserId, body as never);
  }
}

@Controller('reviews')
export class ReviewActionsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Post(':id/reply')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60 * 60 * 1000 } })
  async reply(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') reviewId: string,
    @Body(ReplyToReviewPipe) body: unknown,
  ) {
    return this.reviews.replyTo(user, reviewId, body as never);
  }
}
