import { describe, expect, it, vi } from 'vitest';

import { AdminReportsService } from '../reports/admin-reports.service.js';

interface BuildOptions {
  listingStatus?: string;
  openReports?: number;
  lastHistoryReason?: string | null;
}

function build(opts: BuildOptions = {}) {
  const findUnique = vi.fn().mockResolvedValue({
    id: 'r1',
    status: 'OPEN',
    targetType: 'LISTING',
    targetId: 'l1',
  });
  const update = vi.fn().mockResolvedValue({});
  const userUpdate = vi.fn().mockResolvedValue({});
  const deleteMany = vi.fn().mockResolvedValue({ count: 1 });
  const actionCreate = vi.fn().mockResolvedValue({});
  const listingFindUnique = vi.fn().mockResolvedValue({
    authorId: 'u-author',
    status: opts.listingStatus ?? 'PUBLISHED',
    deletedAt: null,
  });
  const reportCount = vi.fn().mockResolvedValue(opts.openReports ?? 0);
  const historyFindFirst = vi
    .fn()
    .mockResolvedValue(
      opts.lastHistoryReason === null ? null : { reason: opts.lastHistoryReason ?? null },
    );
  const transaction = vi.fn(async (ops: unknown[]) => Promise.all(ops as Promise<unknown>[]));

  const prisma = {
    report: { findUnique, update, count: reportCount },
    user: { update: userUpdate },
    refreshToken: { deleteMany },
    adminAction: { create: actionCreate },
    listing: { findUnique: listingFindUnique },
    review: { findUnique: vi.fn() },
    listingHistory: { findFirst: historyFindFirst },
    $transaction: transaction,
  } as unknown as ConstructorParameters<typeof AdminReportsService>[0];

  const moderation = {
    unpublishForReport: vi.fn().mockResolvedValue(undefined),
    reject: vi.fn().mockResolvedValue({}),
    approve: vi.fn().mockResolvedValue({}),
  } as unknown as ConstructorParameters<typeof AdminReportsService>[1];

  return {
    service: new AdminReportsService(prisma, moderation),
    update,
    deleteMany,
    moderation,
    reportCount,
    historyFindFirst,
  };
}

describe('AdminReportsService.resolve', () => {
  it('HIDE_LISTING: снимает с публикации и отклоняет объявление', async () => {
    const { service, update, moderation } = build();

    const res = await service.resolve('mod-1', 'r1', {
      resolution: 'Мошенничество',
      action: 'HIDE_LISTING',
    });

    expect(moderation.unpublishForReport).toHaveBeenCalledWith('l1', 'Мошенничество', 'mod-1');
    expect(moderation.reject).toHaveBeenCalledWith('l1', { reason: 'Мошенничество' }, 'mod-1');
    expect(res.status).toBe('RESOLVED');
    expect(update.mock.calls[0]![0].data.status).toBe('RESOLVED');
  });

  it('BAN_USER: банит автора объявления и отзывает токены', async () => {
    const { service, deleteMany, moderation } = build();

    const res = await service.resolve('mod-1', 'r1', { resolution: 'Спам', action: 'BAN_USER' });

    expect(deleteMany).toHaveBeenCalledWith({ where: { userId: 'u-author' } });
    expect(moderation.reject).not.toHaveBeenCalled();
    expect(res.status).toBe('RESOLVED');
  });

  it('NONE: закрывает жалобу как отклонённую, объявление не трогает', async () => {
    const { service, update, moderation } = build({ lastHistoryReason: null });

    const res = await service.resolve('mod-1', 'r1', { resolution: 'Не подтвердилось' });

    expect(moderation.reject).not.toHaveBeenCalled();
    expect(moderation.approve).not.toHaveBeenCalled();
    expect(update.mock.calls[0]![0].data.status).toBe('REJECTED');
    expect(res.status).toBe('REJECTED');
  });

  it('NONE: возвращает объявление в публикацию, если его скрыло автоскрытие и жалоб больше нет', async () => {
    const { service, moderation, reportCount } = build({
      listingStatus: 'REPORTED',
      openReports: 0,
      lastHistoryReason: 'auto-hide: 5 жалоб за 24ч',
    });

    await service.resolve('mod-1', 'r1', { resolution: 'Не подтвердилось' });

    expect(reportCount).toHaveBeenCalledWith({
      where: {
        targetType: 'LISTING',
        targetId: 'l1',
        status: { in: ['OPEN', 'IN_REVIEW'] },
      },
    });
    expect(moderation.approve).toHaveBeenCalledWith(
      'l1',
      { reason: expect.stringContaining('Автоскрытие отменено') },
      'mod-1',
    );
  });

  it('NONE: не возвращает объявление, пока остались открытые жалобы', async () => {
    const { service, moderation } = build({
      listingStatus: 'REPORTED',
      openReports: 2,
      lastHistoryReason: 'auto-hide: 5 жалоб за 24ч',
    });

    await service.resolve('mod-1', 'r1', { resolution: 'Не подтвердилось' });

    expect(moderation.approve).not.toHaveBeenCalled();
  });

  it('NONE: не возвращает объявление, скрытое модератором вручную', async () => {
    const { service, moderation } = build({
      listingStatus: 'REPORTED',
      openReports: 0,
      lastHistoryReason: 'Скрыто по жалобе',
    });

    await service.resolve('mod-1', 'r1', { resolution: 'Не подтвердилось' });

    expect(moderation.approve).not.toHaveBeenCalled();
  });
});
