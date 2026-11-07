import { describe, expect, it, vi } from 'vitest';

import type { AuthenticatedUser } from '../../../common/decorators/current-user.decorator.js';
import { ListingsController } from '../listings.controller.js';
import type { ListingsService } from '../listings.service.js';
import type { ListingSimilarService } from '../similar.service.js';
import type { SmartSearchService } from '../smart-search.service.js';

type PriceHistoryPayload = Awaited<ReturnType<ListingsService['getPriceHistory']>>;

function makeController(
  overrides: { getPriceHistory?: ReturnType<typeof vi.fn> } = {},
) {
  const getPriceHistory =
    overrides.getPriceHistory ?? vi.fn<ListingsService['getPriceHistory']>();
  const listings = {
    getPriceHistory,
    getByIdPublic: vi.fn(),
  } as unknown as ListingsService;
  const similar = {} as ListingSimilarService;
  const smart = {} as SmartSearchService;
  return {
    controller: new ListingsController(listings, similar, smart),
    getPriceHistory,
  };
}

describe('ListingsController — GET /listings/:id/price-history', () => {
  it('оборачивает массив в { items } и сохраняет порядок сервиса (desc по changedAt)', async () => {
    const rows: PriceHistoryPayload = [
      { price: '900000', currency: 'RUB', changedAt: '2026-03-01T00:00:00.000Z' },
      { price: '950000', currency: 'RUB', changedAt: '2026-02-01T00:00:00.000Z' },
      { price: '1000000', currency: 'RUB', changedAt: '2026-01-01T00:00:00.000Z' },
    ];
    const { controller, getPriceHistory } = makeController({
      getPriceHistory: vi.fn().mockResolvedValueOnce(rows),
    });

    const res = await controller.priceHistory('listing-1', undefined);

    expect(res).toEqual({ items: rows });
    expect(getPriceHistory).toHaveBeenCalledWith('listing-1', undefined);
    expect(res.items.map((i) => i.changedAt)).toEqual([
      '2026-03-01T00:00:00.000Z',
      '2026-02-01T00:00:00.000Z',
      '2026-01-01T00:00:00.000Z',
    ]);
  });

  it('возвращает { items: [] } когда истории нет', async () => {
    const { controller } = makeController({
      getPriceHistory: vi.fn().mockResolvedValueOnce([]),
    });

    const res = await controller.priceHistory('listing-1', undefined);

    expect(res).toEqual({ items: [] });
  });

  it('пробрасывает viewer (owner) в сервис для доступа к непубличным листингам', async () => {
    const owner = {
      id: 'u-1',
      role: 'USER',
      email: 'u@test',
    } as AuthenticatedUser;
    const { controller, getPriceHistory } = makeController({
      getPriceHistory: vi.fn().mockResolvedValueOnce([]),
    });

    await controller.priceHistory('listing-1', owner);

    expect(getPriceHistory).toHaveBeenCalledWith('listing-1', owner);
  });
});
