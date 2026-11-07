// [admin-reports] Очередь жалоб пользователей: объявления/пользователи/отзывы.
// Решение жалобы может сразу применить действие: скрыть объявление (через
// ModerationService — там state machine, история и индекс) или забанить автора.
import {
  type ReportStatus as ReportStatusType,
  type ReportTargetType,
  ResolveReportRequest,
} from '@avto05/validators';
import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, ReportStatus } from '@prisma/client';
import type { z } from 'zod';

import { Conflict } from '../../../common/exceptions/http-problem.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ModerationService } from '../moderation/moderation.service.js';

interface ListQuery {
  status?: ReportStatus;
  targetType?: ReportTargetType;
  limit: number;
  offset: number;
}

type ResolveInput = z.infer<typeof ResolveReportRequest>;

@Injectable()
export class AdminReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly moderation: ModerationService,
  ) {}

  async list(query: ListQuery) {
    const where: Prisma.ReportWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.targetType ? { targetType: query.targetType } : {}),
    };

    const [rows, total, grouped] = await Promise.all([
      this.prisma.report.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit,
        skip: query.offset,
        include: { reporter: { select: { id: true, email: true, name: true } } },
      }),
      this.prisma.report.count({ where }),
      this.prisma.report.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);

    // Подтягиваем цели одним запросом на тип — без N+1.
    const listingIds = rows.filter((r) => r.targetType === 'LISTING').map((r) => r.targetId);
    const userIds = rows.filter((r) => r.targetType === 'USER').map((r) => r.targetId);
    const reviewIds = rows.filter((r) => r.targetType === 'REVIEW').map((r) => r.targetId);

    const [listings, users, reviews] = await Promise.all([
      listingIds.length
        ? this.prisma.listing.findMany({
            where: { id: { in: listingIds } },
            select: {
              id: true,
              shortId: true,
              title: true,
              status: true,
              deletedAt: true,
              author: { select: { id: true, email: true } },
            },
          })
        : [],
      userIds.length
        ? this.prisma.user.findMany({
            where: { id: { in: userIds } },
            select: { id: true, email: true, name: true, status: true },
          })
        : [],
      reviewIds.length
        ? this.prisma.review.findMany({
            where: { id: { in: reviewIds } },
            select: { id: true, rating: true, text: true, status: true, targetUserId: true },
          })
        : [],
    ]);

    const listingById = new Map(listings.map((l) => [l.id, l]));
    const userById = new Map(users.map((u) => [u.id, u]));
    const reviewById = new Map(reviews.map((r) => [r.id, r]));

    return {
      items: rows.map((report) => ({
        id: report.id,
        targetType: report.targetType,
        targetId: report.targetId,
        reason: report.reason,
        comment: report.comment,
        status: report.status,
        createdAt: report.createdAt,
        resolvedAt: report.resolvedAt,
        resolution: report.resolution,
        reporter: report.reporter,
        listing: listingById.get(report.targetId) ?? null,
        targetUser: userById.get(report.targetId) ?? null,
        review: reviewById.get(report.targetId) ?? null,
      })),
      total,
      limit: query.limit,
      offset: query.offset,
      counts: Object.fromEntries(grouped.map((row) => [row.status, row._count._all])),
    };
  }

  async resolve(actorId: string, reportId: string, input: ResolveInput) {
    const report = await this.prisma.report.findUnique({
      where: { id: reportId },
      select: { id: true, status: true, targetType: true, targetId: true },
    });
    if (!report) throw new NotFoundException('Report not found');
    if (report.status === 'RESOLVED' || report.status === 'REJECTED') {
      throw Conflict('Жалоба уже закрыта.', { code: 'report_closed' });
    }

    const action = input.action ?? 'NONE';

    if (action === 'HIDE_LISTING' && report.targetType === 'LISTING') {
      // PUBLISHED → REPORTED (снять с публикации) → REJECTED (отклонить).
      // State machine не разрешает PUBLISHED → REJECTED напрямую.
      await this.moderation.unpublishForReport(report.targetId, input.resolution, actorId);
      await this.moderation.reject(report.targetId, { reason: input.resolution }, actorId);
    }

    if (action === 'BAN_USER') {
      const userId = await this.resolveTargetUserId(report.targetType, report.targetId);
      if (userId) {
        await this.prisma.$transaction([
          this.prisma.user.update({ where: { id: userId }, data: { status: 'BANNED' } }),
          this.prisma.refreshToken.deleteMany({ where: { userId } }),
          this.prisma.adminAction.create({
            data: {
              actorId,
              action: 'user.ban',
              targetType: 'User',
              targetId: userId,
              payload: { reason: input.resolution, via: 'report' } as Prisma.InputJsonValue,
              ip: 'admin-ui',
              userAgent: 'admin-ui',
            },
          }),
        ]);
      }
    }

    // NONE = жалоба не подтвердилась; WARN/HIDE/BAN = подтвердилась.
    const status: ReportStatusType = action === 'NONE' ? 'REJECTED' : 'RESOLVED';

    await this.prisma.report.update({
      where: { id: reportId },
      data: {
        status,
        resolverId: actorId,
        resolution: input.resolution,
        resolvedAt: new Date(),
      },
    });

    // Если объявление скрыла система по массовым жалобам, а все жалобы
    // отклонены — возвращаем его в публикацию. Решение модератора важнее порога.
    if (status === 'REJECTED' && report.targetType === 'LISTING') {
      await this.maybeRestoreAutoHidden(report.targetId, actorId);
    }

    return { ok: true as const, status };
  }

  private async maybeRestoreAutoHidden(listingId: string, actorId: string): Promise<void> {
    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      select: { status: true, deletedAt: true },
    });
    if (!listing || listing.deletedAt || listing.status !== 'REPORTED') return;

    const openReports = await this.prisma.report.count({
      where: {
        targetType: 'LISTING',
        targetId: listingId,
        status: { in: ['OPEN', 'IN_REVIEW'] },
      },
    });
    if (openReports > 0) return;

    // Возвращаем только то, что скрыл автоскрипт: ручное скрытие модератором
    // так не отменяется.
    const latest = await this.prisma.listingHistory.findFirst({
      where: { listingId, action: 'STATUS_CHANGE' },
      orderBy: { createdAt: 'desc' },
      select: { reason: true },
    });
    if (!latest?.reason?.startsWith('auto-hide:')) return;

    await this.moderation.approve(
      listingId,
      { reason: 'Автоскрытие отменено: жалобы отклонены модератором' },
      actorId,
    );
  }

  private async resolveTargetUserId(
    targetType: string,
    targetId: string,
  ): Promise<string | null> {
    if (targetType === 'USER') return targetId;
    if (targetType === 'LISTING') {
      const listing = await this.prisma.listing.findUnique({
        where: { id: targetId },
        select: { authorId: true },
      });
      return listing?.authorId ?? null;
    }
    if (targetType === 'REVIEW') {
      const review = await this.prisma.review.findUnique({
        where: { id: targetId },
        select: { authorId: true },
      });
      return review?.authorId ?? null;
    }
    return null;
  }
}
