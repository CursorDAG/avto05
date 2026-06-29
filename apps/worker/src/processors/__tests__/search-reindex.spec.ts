// [track-D-phase3] Тест handlePromotionChanged: подменяет MeiliClient и
// проверяет три ветки — empty listingId, не найден, реальный reindex с
// корректным promotionRank и mapping'ом полей.

import { describe, expect, it, vi } from 'vitest';

import type { MeiliClient } from '../../search/meili-client.js';
import {
  handlePromotionChanged,
  type PromotionChangedPayload,
} from '../search-reindex.processor.js';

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
  promotionType: 'TOP' as const,
  promotedUntil: new Date('2099-06-01T00:00:00Z'),
  createdAt: new Date('2026-04-15T12:00:00Z'),
};

describe('handlePromotionChanged', () => {
  it('пустой listingId → skipped без обращения к prisma и Meili', async () => {
    const prisma = { listing: { findUnique: vi.fn() } } as never;
    const updateDocuments = vi.fn();
    const result = await handlePromotionChanged(prisma, makeMeili(updateDocuments), makeLogger(), {
      listingId: '',
      promotionType: 'BOOST',
      promotedUntil: null,
      reason: 'PAID',
    } as PromotionChangedPayload);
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
    const result = await handlePromotionChanged(prisma, makeMeili(updateDocuments), makeLogger(), {
      listingId: 'absent-id',
      promotionType: null,
      promotedUntil: null,
      reason: 'EXPIRED',
    });
    expect(result).toEqual({ skipped: 'listing-not-found' });
    expect(findUnique).toHaveBeenCalledOnce();
    expect(updateDocuments).not.toHaveBeenCalled();
  });

  it('валидный listing с активным TOP → reindexed, promotionRank=3', async () => {
    const findUnique = vi.fn().mockResolvedValue(baseListing);
    const updateDocuments = vi.fn().mockResolvedValue({ taskUid: 42 });
    const prisma = { listing: { findUnique } } as never;
    const result = await handlePromotionChanged(prisma, makeMeili(updateDocuments), makeLogger(), {
      listingId: 'l1',
      promotionType: 'TOP',
      promotedUntil: '2099-06-01T00:00:00.000Z',
      reason: 'PAID',
    });
    expect(result).toEqual({ reindexed: 'l1', taskUid: 42 });
    expect(updateDocuments).toHaveBeenCalledOnce();
    const [docs] = updateDocuments.mock.calls[0]!;
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({
      id: 'l1',
      promotionType: 'TOP',
      promotionRank: 3,
      brand: { name: 'BMW' },
      model: { name: 'X5' },
      priceAmount: 2500000,
      driveType: 'AWD',
    });
  });

  it('promo истёк → promotionRank=0', async () => {
    const expired = {
      ...baseListing,
      promotionType: 'PREMIUM' as const,
      promotedUntil: new Date('2020-01-01T00:00:00Z'),
    };
    const findUnique = vi.fn().mockResolvedValue(expired);
    const updateDocuments = vi.fn().mockResolvedValue({ taskUid: 7 });
    const prisma = { listing: { findUnique } } as never;
    const result = await handlePromotionChanged(prisma, makeMeili(updateDocuments), makeLogger(), {
      listingId: 'l1',
      promotionType: 'PREMIUM',
      promotedUntil: '2020-01-01T00:00:00.000Z',
      reason: 'EXPIRED',
    });
    expect(result).toEqual({ reindexed: 'l1', taskUid: 7 });
    const [docs] = updateDocuments.mock.calls[0]!;
    expect(docs[0].promotionRank).toBe(0);
    expect(docs[0].promotionType).toBe('PREMIUM');
  });

  it('promotionType=null → promotionRank=0, документ остаётся', async () => {
    const cleared = {
      ...baseListing,
      promotionType: null,
      promotedUntil: null,
    };
    const findUnique = vi.fn().mockResolvedValue(cleared);
    const updateDocuments = vi.fn().mockResolvedValue({ taskUid: 11 });
    const prisma = { listing: { findUnique } } as never;
    const result = await handlePromotionChanged(prisma, makeMeili(updateDocuments), makeLogger(), {
      listingId: 'l1',
      promotionType: null,
      promotedUntil: null,
      reason: 'REFUNDED',
    });
    expect(result).toEqual({ reindexed: 'l1', taskUid: 11 });
    const [docs] = updateDocuments.mock.calls[0]!;
    expect(docs[0].promotionRank).toBe(0);
    expect(docs[0].promotionType).toBeNull();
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
      {
        listingId: 'l-del',
        promotionType: null,
        promotedUntil: null,
        reason: 'CRUD',
        action: 'delete',
      },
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
      {
        listingId: 'l1',
        promotionType: null,
        promotedUntil: null,
        reason: 'CRUD',
        action: 'upsert',
      },
    );
    expect(result).toEqual({ reindexed: 'l1', taskUid: 5 });
    expect(updateDocuments).toHaveBeenCalledOnce();
    expect(deleteDocument).not.toHaveBeenCalled();
  });
});
