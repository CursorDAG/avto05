import { Module } from '@nestjs/common';

import { PrismaModule } from '../prisma/prisma.module.js';

import { BadgesService } from './badges.service.js';
import { ReviewsInlineWorkerHost } from './inline-worker.host.js';
import { ModReviewsController } from './mod-reviews.controller.js';
import { ModReviewsService } from './mod-reviews.service.js';
import { ReviewQueueService } from './review-queue.service.js';
import { ReviewsConfigService } from './reviews-config.service.js';
import { ReviewActionsController, ReviewsController } from './reviews.controller.js';
import { ReviewsService } from './reviews.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [ReviewsController, ReviewActionsController, ModReviewsController],
  providers: [
    ReviewsService,
    ReviewsConfigService,
    ReviewQueueService,
    ModReviewsService,
    BadgesService,
    ReviewsInlineWorkerHost,
  ],
  exports: [ReviewsService, BadgesService],
})
export class ReviewsModule {}
