import { describe, expect, it, vi } from 'vitest';

import { ReportAutoHideService } from '../report-auto-hide.service.js';

interface FakePrisma {
  listing: { findUnique: ReturnType<typeof vi.fn>; updateMany: ReturnType<typeof vi.fn> };
  report: { findMany: ReturnType<typeof vi.fn> };
  listingHistory: { create: ReturnType<typeof vi.fn> };
  $transaction: (cb: (tx: FakePrisma) => Promise<boolean>) => Promise<boolean>;
}

const PUBLISHED = { id: 'l1', status: 'PUBLISHED', deletedAt: null, authorId: 'author-1' };

function build(
  opts: {
    listing?: Record<string, unknown> | null;
    reporters?: Array<{ reporterId: string }>;
    config?: Record<string, unknown>;
    updateCount?: number;
  } = {},
) {
  const prisma: FakePrisma = {
    listing: {
      findUnique: vi.fn().mockResolvedValue(opts.listing === undefined ? PUBLISHED : opts.listing),
      updateMany: vi.fn().mockResolvedValue({ count: opts.updateCount ?? 1 }),
    },
    report: { findMany: vi.fn().mockResolvedValue(opts.reporters ?? []) },
    listingHistory: { create: vi.fn().mockResolvedValue({}) },
    $transaction: async () => false,
  };
  prisma.$transaction = async (cb) => cb(prisma);

  const config = {
    get: vi.fn(async (key: string, fallback: unknown) => {
      const values = opts.config ?? {};
      return key in values ? values[key] : fallback;
    }),
  };
  const searchIndex = { emitListingChanged: vi.fn().mockResolvedValue(undefined) };

  const service = new ReportAutoHideService(prisma as never, config as never, searchIndex as never);
  return { service, prisma, config, searchIndex };
}

function reporters(count: number) {
  return Array.from({ length: count }, (_, i) => ({ reporterId: `reporter-${i}` }));
}

describe('ReportAutoHideService', () => {
  it('выключено при пороге 0: конфиг читается, объявление не трогаем', async () => {
    const { service, prisma } = build({
      config: { 'moderation.autoHideReportsThreshold': 0 },
      reporters: reporters(10),
    });

    await expect(service.maybeHideListing('l1')).resolves.toBe(false);
    expect(prisma.report.findMany).not.toHaveBeenCalled();
    expect(prisma.listing.updateMany).not.toHaveBeenCalled();
  });

  it('не скрывает, если жалоб меньше порога', async () => {
    const { service, prisma } = build({
      config: { 'moderation.autoHideReportsThreshold': 3 },
      reporters: reporters(2),
    });

    await expect(service.maybeHideListing('l1')).resolves.toBe(false);
    expect(prisma.listing.updateMany).not.toHaveBeenCalled();
    expect(prisma.listingHistory.create).not.toHaveBeenCalled();
  });

  it('скрывает объявление по достижении порога и пишет историю', async () => {
    const { service, prisma, searchIndex } = build({
      config: { 'moderation.autoHideReportsThreshold': 2 },
      reporters: reporters(2),
    });

    await expect(service.maybeHideListing('l1')).resolves.toBe(true);

    expect(prisma.listing.updateMany).toHaveBeenCalledWith({
      where: { id: 'l1', status: 'PUBLISHED', deletedAt: null },
      data: { status: 'REPORTED' },
    });
    const history = prisma.listingHistory.create.mock.calls[0]![0].data;
    expect(history).toMatchObject({
      listingId: 'l1',
      action: 'STATUS_CHANGE',
      actorId: null,
      fromState: { status: 'PUBLISHED' },
      toState: { status: 'REPORTED' },
    });
    expect(history.reason).toMatch(/^auto-hide: 2 жалоб/);
    expect(searchIndex.emitListingChanged).toHaveBeenCalledWith('l1', 'delete');
  });

  it('не скрывает неопубликованное объявление', async () => {
    const { service, prisma } = build({ listing: { ...PUBLISHED, status: 'SUBMITTED' } });

    await expect(service.maybeHideListing('l1')).resolves.toBe(false);
    expect(prisma.report.findMany).not.toHaveBeenCalled();
  });

  it('анти-абьюз: считает уникальных жалобщиков старше минимального возраста', async () => {
    const { service, prisma } = build({
      config: {
        'moderation.autoHideReportsThreshold': 1,
        'moderation.autoHideMinAccountAgeHours': 48,
      },
      reporters: reporters(1),
    });

    await service.maybeHideListing('l1');

    const where = prisma.report.findMany.mock.calls[0]![0].where;
    expect(where).toMatchObject({
      targetType: 'LISTING',
      targetId: 'l1',
      reporterId: { not: 'author-1' },
      status: { in: ['OPEN', 'IN_REVIEW'] },
      reporter: { status: 'ACTIVE', deletedAt: null },
    });
    expect(where.reporter.createdAt.lte).toBeInstanceOf(Date);
    expect(prisma.report.findMany.mock.calls[0]![0].distinct).toEqual(['reporterId']);
  });

  it('не пишет историю, если объявление уже скрыли параллельно', async () => {
    const { service, prisma, searchIndex } = build({
      config: { 'moderation.autoHideReportsThreshold': 1 },
      reporters: reporters(1),
      updateCount: 0,
    });

    await expect(service.maybeHideListing('l1')).resolves.toBe(false);
    expect(prisma.listingHistory.create).not.toHaveBeenCalled();
    expect(searchIndex.emitListingChanged).not.toHaveBeenCalled();
  });
});
