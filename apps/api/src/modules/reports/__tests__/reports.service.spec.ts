import { describe, expect, it, vi } from 'vitest';

import { ReportsService } from '../reports.service.js';

function build(listing: Record<string, unknown> | null, existingReport: unknown = null) {
  const reportFindFirst = vi.fn().mockResolvedValue(existingReport);
  const reportCreate = vi.fn().mockResolvedValue({ id: 'rep-1', status: 'OPEN' });
  const prisma = {
    listing: { findFirst: vi.fn().mockResolvedValue(listing) },
    user: { findFirst: vi.fn().mockResolvedValue({ id: 'other' }) },
    review: { findUnique: vi.fn().mockResolvedValue({ id: 'rev-1' }) },
    report: { findFirst: reportFindFirst, create: reportCreate },
  } as unknown as ConstructorParameters<typeof ReportsService>[0];

  const autoHide = { maybeHideListing: vi.fn().mockResolvedValue(false) };

  return {
    service: new ReportsService(prisma, autoHide as never),
    reportCreate,
    autoHide,
  };
}

const author = { id: 'author-1', status: 'PUBLISHED' };
const reporter = { id: 'user-1' } as never;

describe('ReportsService.create', () => {
  it('не даёт пожаловаться на своё объявление', async () => {
    const { service } = build({ id: 'l1', authorId: 'user-1', status: 'PUBLISHED' });

    await expect(
      service.create(reporter, { targetType: 'LISTING', targetId: 'l1', reason: 'SPAM' }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('не даёт пожаловаться на неопубликованное объявление', async () => {
    const { service } = build({ id: 'l1', authorId: 'author-1', status: 'SUBMITTED' });

    await expect(
      service.create(reporter, { targetType: 'LISTING', targetId: 'l1', reason: 'SPAM' }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('дедуплицирует открытую жалобу', async () => {
    const { service } = build(author, { id: 'existing' });

    await expect(
      service.create(reporter, { targetType: 'LISTING', targetId: 'l1', reason: 'SPAM' }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('создаёт жалобу на чужое опубликованное объявление', async () => {
    const { service, reportCreate } = build(author);

    const res = await service.create(reporter, {
      targetType: 'LISTING',
      targetId: 'l1',
      reason: 'SPAM',
    });

    expect(reportCreate).toHaveBeenCalled();
    expect(res).toEqual({ id: 'rep-1', status: 'OPEN' });
  });

  it('после жалобы на объявление проверяет порог автоскрытия', async () => {
    const { service, autoHide } = build(author);

    await service.create(reporter, { targetType: 'LISTING', targetId: 'l1', reason: 'SPAM' });

    expect(autoHide.maybeHideListing).toHaveBeenCalledWith('l1');
  });

  it('сбой автоскрытия не роняет создание жалобы', async () => {
    const { service, autoHide } = build(author);
    autoHide.maybeHideListing.mockRejectedValue(new Error('db down'));

    await expect(
      service.create(reporter, { targetType: 'LISTING', targetId: 'l1', reason: 'SPAM' }),
    ).resolves.toEqual({ id: 'rep-1', status: 'OPEN' });
  });

  it('для жалоб на пользователя/отзыв автоскрытие не запускается', async () => {
    const { service, autoHide } = build(author);

    await service.create(reporter, { targetType: 'USER', targetId: 'u2', reason: 'SPAM' });

    expect(autoHide.maybeHideListing).not.toHaveBeenCalled();
  });
});
