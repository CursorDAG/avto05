import { HttpException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { ModerationService } from '../moderation/moderation.service.js';

function buildService(listing: { status: string; deletedAt?: Date | null } | null) {
  const listingUpdate = vi.fn().mockResolvedValue({ id: 'listing-1' });
  const historyCreate = vi.fn().mockResolvedValue(undefined);
  const findMany = vi.fn().mockResolvedValue([]);
  const count = vi.fn().mockResolvedValue(0);
  const groupBy = vi.fn().mockResolvedValue([
    { status: 'SUBMITTED', _count: { _all: 2 } },
    { status: 'NEEDS_HUMAN', _count: { _all: 1 } },
  ]);
  const scoreFindMany = vi.fn().mockResolvedValue([]);
  const prisma = {
    listing: {
      findUnique: vi
        .fn()
        .mockResolvedValue(listing ? { authorId: 'user-1', deletedAt: null, ...listing } : null),
      update: listingUpdate,
      findMany,
      count,
      groupBy,
    },
    listingScore: { findMany: scoreFindMany },
    listingHistory: { create: historyCreate },
  } as unknown as ConstructorParameters<typeof ModerationService>[0];
  const emit = vi.fn().mockResolvedValue(undefined);
  const searchIndex = {
    emitListingChanged: emit,
  } as unknown as ConstructorParameters<typeof ModerationService>[1];
  return {
    service: new ModerationService(prisma, searchIndex),
    listingUpdate,
    historyCreate,
    findMany,
    scoreFindMany,
    emit,
  };
}

describe('ModerationService — очередь', () => {
  it('показывает и SUBMITTED, и NEEDS_HUMAN', async () => {
    const { service, findMany } = buildService(null);

    await service.getQueue({});

    const where = findMany.mock.calls[0]![0].where as { status: { in: string[] } };
    expect(where.status.in).toEqual(['SUBMITTED', 'NEEDS_HUMAN']);
  });

  it('фильтрует по status из query', async () => {
    const { service, findMany } = buildService(null);

    await service.getQueue({ status: 'NEEDS_HUMAN' });

    const where = findMany.mock.calls[0]![0].where as { status: { in: string[] } };
    expect(where.status.in).toEqual(['NEEDS_HUMAN']);
  });

  it('сортирует по убыванию риска (высокий fraudScore — первым)', async () => {
    const { service, findMany } = buildService(null);

    await service.getQueue({});

    expect(findMany.mock.calls[0]![0].orderBy).toEqual([
      { fraudScore: { sort: 'desc', nulls: 'last' } },
      { createdAt: 'asc' },
    ]);
  });

  it('подмешивает сигналы скоринга и счётчики статусов', async () => {
    const { service, findMany, scoreFindMany } = buildService(null);
    findMany.mockResolvedValue([
      {
        id: 'listing-1',
        shortId: 'A1',
        title: 'Lada',
        price: 100,
        status: 'SUBMITTED',
        kind: 'VEHICLE',
        fraudScore: 70,
        createdAt: new Date(),
        author: { id: 'u1', email: 'u@example.com', role: 'USER', verifiedPhones: [] },
        photos: [],
      },
    ]);
    scoreFindMany.mockResolvedValue([
      { listingId: 'listing-1', signals: [{ code: 'DUPLICATE_PHOTO', weight: 35 }] },
    ]);

    const result = await service.getQueue({});

    expect(result.items[0]!.scoreSignals).toEqual([{ code: 'DUPLICATE_PHOTO', weight: 35 }]);
    expect(result.counts).toEqual({ SUBMITTED: 2, NEEDS_HUMAN: 1 });
  });
});

describe('ModerationService — approve', () => {
  it('SUBMITTED → PUBLISHED, пишет историю и индексирует', async () => {
    const { service, listingUpdate, historyCreate, emit } = buildService({ status: 'SUBMITTED' });

    await service.approve('listing-1', {}, 'mod-1');

    expect(listingUpdate.mock.calls[0]![0].data.status).toBe('PUBLISHED');
    expect(historyCreate.mock.calls[0]![0].data.fromState).toEqual({ status: 'SUBMITTED' });
    expect(emit).toHaveBeenCalledWith('listing-1', 'upsert');
  });

  it('уже опубликованное → 409, без изменений', async () => {
    const { service, listingUpdate } = buildService({ status: 'PUBLISHED' });

    const error = await service.approve('listing-1', {}, 'mod-1').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(409);
    expect(listingUpdate).not.toHaveBeenCalled();
  });

  it('удалённое → 404', async () => {
    const { service } = buildService({ status: 'SUBMITTED', deletedAt: new Date() });

    await expect(service.approve('listing-1', {}, 'mod-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('ModerationService — reject', () => {
  it('NEEDS_HUMAN → REJECTED без удаления из индекса', async () => {
    const { service, listingUpdate, emit } = buildService({ status: 'NEEDS_HUMAN' });

    await service.reject('listing-1', { reason: 'Нет фото авто' }, 'mod-1');

    expect(listingUpdate.mock.calls[0]![0].data.status).toBe('REJECTED');
    expect(emit).not.toHaveBeenCalled();
  });

  it('REPORTED → REJECTED удаляет документ из поиска', async () => {
    const { service, emit } = buildService({ status: 'REPORTED' });

    await service.reject('listing-1', { reason: 'Мошенничество' }, 'mod-1');

    expect(emit).toHaveBeenCalledWith('listing-1', 'delete');
  });

  it('PUBLISHED → 409', async () => {
    const { service } = buildService({ status: 'PUBLISHED' });

    const error = await service
      .reject('listing-1', { reason: 'x' }, 'mod-1')
      .catch((e: unknown) => e);

    expect((error as HttpException).getStatus()).toBe(409);
  });
});
