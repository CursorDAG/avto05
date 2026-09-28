import type { ModerationDecisionRequest, ModerationRejectRequest } from '@avto05/validators';
import { Injectable, NotFoundException } from '@nestjs/common';
import { ListingStatus, UserRole } from '@prisma/client';

import { Conflict } from '../../../common/exceptions/http-problem.js';
import { SearchIndexEventsService } from '../../listings/search-index-events.service.js';
import { canTransition } from '../../listings/state-machine.js';
import { PrismaService } from '../../prisma/prisma.service.js';

interface ModerationQueueQuery {
  limit?: number;
  offset?: number;
  priorityOnly?: boolean;
}

// При включённой премодерации submit ставит SUBMITTED; NEEDS_HUMAN выставляет
// антифрод-скоринг. Автоодобряющего воркера нет, поэтому SUBMITTED тоже ждёт человека.
const QUEUE_STATUSES = [ListingStatus.SUBMITTED, ListingStatus.NEEDS_HUMAN];

@Injectable()
export class ModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly searchIndex: SearchIndexEventsService,
  ) {}

  async getQueue(query: ModerationQueueQuery) {
    const { limit = 20, offset = 0, priorityOnly = false } = query;

    const where = {
      status: { in: QUEUE_STATUSES },
      deletedAt: null,
      ...(priorityOnly && {
        OR: [
          { fraudScore: { lt: 50 } },
          { author: { role: UserRole.DEALER } },
          { price: { gt: 5000000 } },
        ],
      }),
    };

    const [items, total] = await Promise.all([
      this.prisma.listing.findMany({
        where,
        select: {
          id: true,
          shortId: true,
          title: true,
          price: true,
          status: true,
          kind: true,
          fraudScore: true,
          createdAt: true,
          author: {
            select: {
              id: true,
              email: true,
              role: true,
              verifiedPhones: {
                select: { phone: true, verifiedAt: true },
              },
            },
          },
          photos: {
            select: { url: true },
            orderBy: { createdAt: 'asc' },
            take: 1,
          },
        },
        orderBy: [
          { fraudScore: 'asc' },
          { createdAt: 'asc' },
        ],
        take: limit,
        skip: offset,
      }),
      this.prisma.listing.count({ where }),
    ]);

    return {
      items: items.map((item) => ({
        ...item,
        thumbnail: item.photos[0]?.url ?? null,
        photos: undefined,
      })),
      total,
      limit,
      offset,
    };
  }

  async getStats() {
    const [pending, approvedToday, rejectedToday] = await Promise.all([
      this.prisma.listing.count({
        where: { status: { in: QUEUE_STATUSES }, deletedAt: null },
      }),
      // По moderatedAt, а не publishedAt: без премодерации объявления публикуются
      // сами, и они не должны попадать в «одобрено модератором сегодня».
      this.prisma.listing.count({
        where: {
          status: 'PUBLISHED',
          moderatedAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
        },
      }),
      this.prisma.listing.count({
        where: {
          status: 'REJECTED',
          moderatedAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
        },
      }),
    ]);

    // Средний интервал модерации за последние 100 публикаций
    const recentPublished = await this.prisma.listing.findMany({
      where: {
        status: 'PUBLISHED',
        publishedAt: { not: null },
        moderatedAt: { not: null },
      },
      select: {
        publishedAt: true,
        createdAt: true,
      },
      orderBy: { publishedAt: 'desc' },
      take: 100,
    });

    const avgModerationTimeMs = recentPublished.length
      ? recentPublished.reduce((sum, l) => {
          const diff = l.publishedAt!.getTime() - l.createdAt.getTime();
          return sum + diff;
        }, 0) / recentPublished.length
      : 0;

    return {
      pending,
      approvedToday,
      rejectedToday,
      avgModerationTimeMinutes: Math.round(avgModerationTimeMs / 60000),
    };
  }

  async getDetails(listingId: string) {
    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      include: {
        author: {
          select: {
            id: true,
            email: true,
            role: true,
            name: true,
            createdAt: true,
            isDealer: true,
            dealerProfileId: true,
            verifiedPhones: {
              select: { phone: true, verifiedAt: true },
            },
            dealerProfile: {
              select: {
                id: true,
                companyName: true,
                inn: true,
              },
            },
          },
        },
        photos: {
          orderBy: { createdAt: 'asc' },
        },
        brand: true,
        modelRef: true,
        _count: {
          select: {
            views: true,
          },
        },
      },
    });

    if (!listing) {
      throw new NotFoundException(`Listing ${listingId} not found`);
    }

    // История модераций
    const moderationHistory = await this.prisma.listingHistory.findMany({
      where: {
        listingId,
        action: { in: ['PUBLISHED', 'REJECTED', 'UNPUBLISHED'] },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    // Похожие объявления пользователя
    const userListings = await this.prisma.listing.count({
      where: {
        authorId: listing.authorId,
        deletedAt: null,
      },
    });

    return {
      listing,
      moderationHistory,
      userListingsCount: userListings,
    };
  }

  async approve(listingId: string, action: typeof ModerationDecisionRequest._type, moderatorId: string) {
    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      select: { status: true, authorId: true, deletedAt: true },
    });

    if (!listing || listing.deletedAt) {
      throw new NotFoundException(`Listing ${listingId} not found`);
    }

    if (!canTransition(listing.status, ListingStatus.PUBLISHED)) {
      throw Conflict(`Нельзя одобрить объявление в статусе ${listing.status}.`, {
        code: 'invalid_status_transition',
      });
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); // +30 дней

    const updated = await this.prisma.listing.update({
      where: { id: listingId },
      data: {
        status: ListingStatus.PUBLISHED,
        publishedAt: now,
        expiresAt,
        moderatedById: moderatorId,
        moderatedAt: now,
      },
    });

    await this.prisma.listingHistory.create({
      data: {
        listingId,
        action: 'PUBLISHED',
        actorId: moderatorId,
        fromState: { status: listing.status },
        toState: { status: ListingStatus.PUBLISHED },
        reason: action.reason,
      },
    });

    await this.searchIndex.emitListingChanged(listingId, 'upsert');

    return updated;
  }

  async reject(listingId: string, action: typeof ModerationRejectRequest._type, moderatorId: string) {
    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      select: { status: true, authorId: true, deletedAt: true },
    });

    if (!listing || listing.deletedAt) {
      throw new NotFoundException(`Listing ${listingId} not found`);
    }

    if (!canTransition(listing.status, ListingStatus.REJECTED)) {
      throw Conflict(`Нельзя отклонить объявление в статусе ${listing.status}.`, {
        code: 'invalid_status_transition',
      });
    }

    const now = new Date();

    const updated = await this.prisma.listing.update({
      where: { id: listingId },
      data: {
        status: ListingStatus.REJECTED,
        moderatedAt: now,
        moderatedById: moderatorId,
        rejectReason: action.reason,
      },
    });

    await this.prisma.listingHistory.create({
      data: {
        listingId,
        action: 'REJECTED',
        actorId: moderatorId,
        fromState: { status: listing.status },
        toState: { status: ListingStatus.REJECTED },
        reason: action.reason,
      },
    });

    // REPORTED-объявление ещё лежит в индексе — после отклонения его нельзя находить.
    if (listing.status === ListingStatus.REPORTED) {
      await this.searchIndex.emitListingChanged(listingId, 'delete');
    }

    // TODO: отправить уведомление пользователю

    return updated;
  }
}
