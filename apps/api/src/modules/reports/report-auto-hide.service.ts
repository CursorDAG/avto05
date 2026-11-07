import { Injectable, Logger } from '@nestjs/common';

import { AdminConfigService } from '../admin/config/admin-config.service.js';
import { SearchIndexEventsService } from '../listings/search-index-events.service.js';
import { canTransition } from '../listings/state-machine.js';
import { PrismaService } from '../prisma/prisma.service.js';

// Порог/окно/возраст аккаунта — операционные правила модерации, поэтому живут
// в AdminConfig (UI /config), а не в env. 0 жалоб = автоскрытие выключено.
const DEFAULT_THRESHOLD = 5;
const DEFAULT_WINDOW_HOURS = 24;
const DEFAULT_MIN_ACCOUNT_AGE_HOURS = 24;

const HOUR_MS = 60 * 60 * 1000;

export interface AutoHideConfig {
  threshold: number;
  windowHours: number;
  minAccountAgeHours: number;
}

@Injectable()
export class ReportAutoHideService {
  private readonly logger = new Logger(ReportAutoHideService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AdminConfigService,
    private readonly searchIndex: SearchIndexEventsService,
  ) {}

  async loadConfig(): Promise<AutoHideConfig> {
    return {
      threshold: await this.readNumber(
        'moderation.autoHideReportsThreshold',
        DEFAULT_THRESHOLD,
        0,
        100,
      ),
      windowHours: await this.readNumber(
        'moderation.autoHideWindowHours',
        DEFAULT_WINDOW_HOURS,
        1,
        720,
      ),
      minAccountAgeHours: await this.readNumber(
        'moderation.autoHideMinAccountAgeHours',
        DEFAULT_MIN_ACCOUNT_AGE_HOURS,
        0,
        8760,
      ),
    };
  }

  /**
   * Скрывает PUBLISHED-объявление, если по нему набралось N жалоб от разных
   * аккаунтов за окно. Возвращает true, если объявление было скрыто этим вызовом.
   *
   * Анти-абьюз: считаем только уникальных авторов жалоб, только по открытым
   * жалобам, без автора объявления и без «свежих» аккаунтов (их проще накрутить).
   */
  async maybeHideListing(listingId: string): Promise<boolean> {
    const config = await this.loadConfig();
    if (config.threshold <= 0) return false;

    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      select: { id: true, status: true, deletedAt: true, authorId: true },
    });
    if (!listing || listing.deletedAt || listing.status !== 'PUBLISHED') return false;
    if (!canTransition('PUBLISHED', 'REPORTED')) return false;

    const since = new Date(Date.now() - config.windowHours * HOUR_MS);
    const minAccountCreatedAt = new Date(Date.now() - config.minAccountAgeHours * HOUR_MS);

    const reporters = await this.prisma.report.findMany({
      where: {
        targetType: 'LISTING',
        targetId: listingId,
        reporterId: { not: listing.authorId },
        status: { in: ['OPEN', 'IN_REVIEW'] },
        createdAt: { gte: since },
        reporter: {
          status: 'ACTIVE',
          deletedAt: null,
          createdAt: { lte: minAccountCreatedAt },
        },
      },
      select: { reporterId: true },
      distinct: ['reporterId'],
    });

    if (reporters.length < config.threshold) return false;

    // updateMany с условием status=PUBLISHED — защита от гонки: два параллельных
    // отчёта не скроют объявление дважды и не перезапишут историю.
    const hidden = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.listing.updateMany({
        where: { id: listingId, status: 'PUBLISHED', deletedAt: null },
        data: { status: 'REPORTED' },
      });
      if (updated.count !== 1) return false;

      await tx.listingHistory.create({
        data: {
          listingId,
          action: 'STATUS_CHANGE',
          // Автор действия — система: модератора здесь нет.
          actorId: null,
          fromState: { status: 'PUBLISHED' },
          toState: { status: 'REPORTED' },
          reason: `auto-hide: ${reporters.length} жалоб за ${config.windowHours}ч`,
        },
      });
      return true;
    });

    if (!hidden) return false;

    await this.searchIndex.emitListingChanged(listingId, 'delete');
    this.logger.warn(
      `listing auto-hidden by reports: id=${listingId} reports=${reporters.length} window=${config.windowHours}h`,
    );
    return true;
  }

  private async readNumber(
    key: string,
    fallback: number,
    min: number,
    max: number,
  ): Promise<number> {
    const raw = await this.config.get<unknown>(key, fallback);
    const value = Number(raw);
    if (!Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, Math.trunc(value)));
  }
}
