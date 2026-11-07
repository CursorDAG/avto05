// [track-D-phase3] Тест handlePromotionChanged: подменяет MeiliClient и
// проверяет ветки — empty listingId, не найден, reindex с корректными
// promotionTypes/promotionRank из relation promotions.
//
// [contract-change 2026-10-31] Продвижения независимы: «Срочно» и «ТОП»
// могут быть активны одновременно, rank = максимум весов активных типов.

import { describe, expect, it, vi } from 'vitest';

import type { MeiliClient } from '../../search/meili-client.js';
import {
  handlePromotionChanged,
  type PromotionChangedPayload,
} from '../search-reindex.processor.js';

const FUTURE = new Date('2099-06-01T00:00:00Z');
const PAST = new Date('2020-01-01T00:00:00Z');

function makeLogger() {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
    child: vi.fn(),
  } as never;
}

function makeMeili(
  updateDocuments: ReturnType<typeof vi.fn>,
  deleteDocument: ReturnType<typeof vi.fn> = vi.fn(),
): MeiliClient {
  return {
    raw: {} as never,
    listings: () =>
      ({
        updateDocuments,
        deleteDocument,
      }) as never,
  };
}

const baseListing = {
  id: 'l1',
  shortId: 'L1ABCD',
  title: 'BMW X5',
  description: 'Отличное состояние',
  status: 'PUBLISHED',
  brandId: 'br-bmw',
  brandName: 'BMW',
  modelId: 'mo-x5',
  modelName: 'X5',
  regionId: 'r-da',
  cityId: 'c-mh',
  year: 2018,
  price: '2500000.00',
  bodyType: 'SUV',
  fuelType: 'PETROL',
  transmission: 'AUTOMATIC',
  drive: 'AWD',
  promotions: [{ type: 'TOP' as const, until: FUTURE }],
  vehicleAccounting: 'RU',
  createdAt: new Date('2026-04-15T12:00:00Z'),
};

function jobPayload(overrides: Partial<PromotionChangedPayload> = {}): PromotionChangedPayload {
  return {
    listingId: 'l1',
    promotions: [],
    reason: 'PAID',
    ...overrides,
  };
}

describe('handlePromotionChanged', () => {
  it('пустой listingId → skipped без обращения к prisma и Meili', async () => {
    const prisma = { listing: { findUnique: vi.fn() } } as never;
    const updateDocuments = vi.fn();
    const result = await handlePromotionChanged(
      prisma,
      makeMeili(updateDocuments),
      makeLogger(),
      jobPayload({ listingId: '' }),
    );
    expect(result).toEqual({ skipped: 'empty-listing-id' });
    expect(
      (prisma as { listing: { findUnique: ReturnType<typeof vi.fn> } }).listing.findUnique,
    ).not.toHaveBeenCalled();
    expect(updateDocuments).not.toHaveBeenCalled();
  });

  it('listing не найден → skipped, Meili не дёргается', async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    const updateDocuments = vi.fn();
    const prisma = { listing: { findUnique } } as never;
    const result = await handlePromotionChanged(
      prisma,
      makeMeili(updateDocuments),
      makeLogger(),
      jobPayload({ listingId: 'absent-id', reason: 'EXPIRED' }),
    );
    expect(result).toEqual({ skipped: 'listing-not-found' });
    expect(findUnique).toHaveBeenCalledOnce();
    expect(updateDocuments).not.toHaveBeenCalled();
  });

  it('активный TOP → reindexed, promotionTypes=[TOP], promotionRank=3', async () => {
    const findUnique = vi.fn().mockResolvedValue(baseListing);
    const updateDocuments = vi.fn().mockResolvedValue({ taskUid: 42 });
    const prisma = { listing: { findUnique } } as never;
    const result = await handlePromotionChanged(
      prisma,
      makeMeili(updateDocuments),
      makeLogger(),
      jobPayload({
        promotions: [{ type: 'TOP', until: FUTURE.toISOString() }],
      }),
    );
    expect(result).toEqual({ reindexed: 'l1', taskUid: 42 });
    expect(updateDocuments).toHaveBeenCalledOnce();
    const [docs] = updateDocuments.mock.calls[0]!;
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({
      id: 'l1',
      promotionTypes: ['TOP'],
      promotionRank: 3,
      brand: { name: 'BMW' },
      model: { name: 'X5' },
      priceAmount: 2500000,
      driveType: 'AWD',
    });
    // Legacy-полей в документе больше нет.
    expect(docs[0]).not.toHaveProperty('promotionType');
    expect(docs[0]).not.toHaveProperty('promotedUntil');
  });

  it('URGENT и TOP одновременно → promotionRank=5, оба типа в документе', async () => {
    const listing = {
      ...baseListing,
      promotions: [
        { type: 'TOP' as const, until: FUTURE },
        { type: 'URGENT' as const, until: FUTURE },
      ],
    };
    const findUnique = vi.fn().mockResolvedValue(listing);
    const updateDocuments = vi.fn().mockResolvedValue({ taskUid: 43 });
    const prisma = { listing: { findUnique } } as never;
    const result = await handlePromotionChanged(
      prisma,
      makeMeili(updateDocuments),
      makeLogger(),
      jobPayload({
        promotions: [
          { type: 'TOP', until: FUTURE.toISOString() },
          { type: 'URGENT', until: FUTURE.toISOString() },
        ],
      }),
    );
    expect(result).toEqual({ reindexed: 'l1', taskUid: 43 });
    const [docs] = updateDocuments.mock.calls[0]!;
    // Сортировка по весу: URGENT (5) раньше TOP (3).
    expect(docs[0].promotionTypes).toEqual(['URGENT', 'TOP']);
    expect(docs[0].promotionRank).toBe(5);
  });

  it('истёкшее промо → promotionTypes=[], promotionRank=0', async () => {
    const expired = {
      ...baseListing,
      promotions: [{ type: 'PREMIUM' as const, until: PAST }],
    };
    const findUnique = vi.fn().mockResolvedValue(expired);
    const updateDocuments = vi.fn().mockResolvedValue({ taskUid: 7 });
    const prisma = { listing: { findUnique } } as never;
    const result = await handlePromotionChanged(
      prisma,
      makeMeili(updateDocuments),
      makeLogger(),
      jobPayload({ reason: 'EXPIRED' }),
    );
    expect(result).toEqual({ reindexed: 'l1', taskUid: 7 });
    const [docs] = updateDocuments.mock.calls[0]!;
    expect(docs[0].promotionRank).toBe(0);
    expect(docs[0].promotionTypes).toEqual([]);
  });

  it('нет активных промо → promotionRank=0, документ остаётся', async () => {
    const cleared = { ...baseListing, promotions: [] };
    const findUnique = vi.fn().mockResolvedValue(cleared);
    const updateDocuments = vi.fn().mockResolvedValue({ taskUid: 11 });
    const prisma = { listing: { findUnique } } as never;
    const result = await handlePromotionChanged(
      prisma,
      makeMeili(updateDocuments),
      makeLogger(),
      jobPayload({ reason: 'REFUNDED' }),
    );
    expect(result).toEqual({ reindexed: 'l1', taskUid: 11 });
    const [docs] = updateDocuments.mock.calls[0]!;
    expect(docs[0].promotionRank).toBe(0);
    expect(docs[0].promotionTypes).toEqual([]);
  });

  it('action=delete → deleteDocument, БД не читается, updateDocuments не дёргается', async () => {
    const findUnique = vi.fn();
    const updateDocuments = vi.fn();
    const deleteDocument = vi.fn().mockResolvedValue({ taskUid: 99 });
    const prisma = { listing: { findUnique } } as never;
    const result = await handlePromotionChanged(
      prisma,
      makeMeili(updateDocuments, deleteDocument),
      makeLogger(),
      jobPayload({ listingId: 'l-del', reason: 'CRUD', action: 'delete' }),
    );
    expect(result).toEqual({ deleted: 'l-del', taskUid: 99 });
    expect(deleteDocument).toHaveBeenCalledWith('l-del');
    expect(findUnique).not.toHaveBeenCalled();
    expect(updateDocuments).not.toHaveBeenCalled();
  });

  it('action=upsert явный → стандартный reindex (обратная совместимость с отсутствующим action)', async () => {
    const findUnique = vi.fn().mockResolvedValue(baseListing);
    const updateDocuments = vi.fn().mockResolvedValue({ taskUid: 5 });
    const deleteDocument = vi.fn();
    const prisma = { listing: { findUnique } } as never;
    const result = await handlePromotionChanged(
      prisma,
      makeMeili(updateDocuments, deleteDocument),
      makeLogger(),
      jobPayload({ reason: 'CRUD', action: 'upsert' }),
    );
    expect(result).toEqual({ reindexed: 'l1', taskUid: 5 });
    expect(updateDocuments).toHaveBeenCalledOnce();
    expect(deleteDocument).not.toHaveBeenCalled();
  });
});
