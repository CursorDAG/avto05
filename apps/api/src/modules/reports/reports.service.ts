// [reports] Жалобы пользователей на объявления/пользователей/отзывы.
// Модель Report уже была в схеме (использовалась для жалоб на диалоги),
// здесь — публичный вход и админская очередь.
import { CreateReportRequest } from '@avto05/validators';
import { Injectable, Logger } from '@nestjs/common';
import type { z } from 'zod';

import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { BadRequest, Conflict, NotFound } from '../../common/exceptions/http-problem.js';
import { PrismaService } from '../prisma/prisma.service.js';

import { ReportAutoHideService } from './report-auto-hide.service.js';

type CreateReportInput = z.infer<typeof CreateReportRequest>;

@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly autoHide: ReportAutoHideService,
  ) {}

  async create(user: AuthenticatedUser, input: CreateReportInput) {
    await this.assertTarget(user, input);

    const existing = await this.prisma.report.findFirst({
      where: {
        reporterId: user.id,
        targetType: input.targetType,
        targetId: input.targetId,
        status: { in: ['OPEN', 'IN_REVIEW'] },
      },
      select: { id: true },
    });
    if (existing) {
      throw Conflict('Жалоба уже подана и рассматривается.', { code: 'report_exists' });
    }

    const report = await this.prisma.report.create({
      data: {
        reporterId: user.id,
        targetType: input.targetType,
        targetId: input.targetId,
        reason: input.reason,
        comment: input.comment ?? null,
      },
      select: { id: true, status: true },
    });

    // Массовые жалобы скрывают объявление автоматически (порог/окно — AdminConfig).
    // Жалоба уже создана: сбой автоскрытия не должен превращаться в 500.
    if (input.targetType === 'LISTING') {
      try {
        await this.autoHide.maybeHideListing(input.targetId);
      } catch (error) {
        this.logger.warn(
          `auto-hide failed for listing ${input.targetId}: ${(error as Error).message}`,
        );
      }
    }

    return { id: report.id, status: report.status };
  }

  private async assertTarget(user: AuthenticatedUser, input: CreateReportInput): Promise<void> {
    if (input.targetType === 'LISTING') {
      const listing = await this.prisma.listing.findFirst({
        where: { id: input.targetId, deletedAt: null },
        select: { id: true, authorId: true, status: true },
      });
      if (!listing) throw NotFound('Объявление не найдено.');
      if (listing.authorId === user.id) {
        throw BadRequest('Нельзя пожаловаться на своё объявление.', { code: 'own_listing' });
      }
      if (listing.status !== 'PUBLISHED') {
        throw BadRequest('Пожаловаться можно только на опубликованное объявление.', {
          code: 'listing_not_published',
        });
      }
      return;
    }

    if (input.targetType === 'USER') {
      const target = await this.prisma.user.findFirst({
        where: { id: input.targetId, deletedAt: null },
        select: { id: true },
      });
      if (!target) throw NotFound('Пользователь не найден.');
      if (target.id === user.id) {
        throw BadRequest('Нельзя пожаловаться на себя.', { code: 'self_report' });
      }
      return;
    }

    if (input.targetType === 'REVIEW') {
      const review = await this.prisma.review.findUnique({
        where: { id: input.targetId },
        select: { id: true },
      });
      if (!review) throw NotFound('Отзыв не найден.');
      return;
    }

    // MESSAGE: жалобы на сообщения идут через /conversations/:id/report,
    // здесь нужен контекст диалога.
    throw BadRequest('Для этого типа цели используйте профильный эндпоинт.', {
      code: 'unsupported_target',
    });
  }
}
