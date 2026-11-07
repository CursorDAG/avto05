import { describe, expect, it, vi } from 'vitest';

import { AdminListingsService } from '../listings/admin-listings.service.js';

function buildService() {
  const findMany = vi.fn().mockResolvedValue([
    {
      id: 'listing-1',
      shortId: 'A1',
      title: 'Haval Jolion 2023',
      price: '1990000.00',
      currency: 'RUB',
      status: 'PUBLISHED',
      kind: 'VEHICLE',
      year: 2023,
      mileage: 18000,
      cityName: 'Ставрополь',
      regionName: 'Ставропольский край',
      createdAt: new Date('2026-10-20T00:00:00Z'),
      publishedAt: new Date('2026-10-20T00:00:00Z'),
      moderatedAt: null,
      rejectReason: null,
      fraudScore: null,
      author: { id: 'user-1', email: 'user@avto05.ru', role: 'USER' },
      moderator: null,
      photos: [{ url: '/seed/haval-jolion.jpg' }],
    },
  ]);
  const count = vi.fn().mockResolvedValue(1);
  const groupBy = vi.fn().mockResolvedValue([
    { status: 'PUBLISHED', _count: { _all: 8 } },
    { status: 'SUBMITTED', _count: { _all: 2 } },
  ]);
  const prisma = {
    listing: { findMany, count, groupBy },
  } as unknown as ConstructorParameters<typeof AdminListingsService>[0];

  return { service: new AdminListingsService(prisma), findMany, count, groupBy };
}

describe('AdminListingsService', () => {
  it('фильтрует по статусу и поиску, отдаёт обложку и счётчики', async () => {
    const { service, findMany } = buildService();

    const result = await service.list({ status: 'PUBLISHED', limit: 25, offset: 0, q: ' haval ' });

    const where = findMany.mock.calls[0]![0].where as {
      status?: string;
      OR?: unknown[];
    };
    expect(where.status).toBe('PUBLISHED');
    expect(where.OR).toHaveLength(3);

    expect(result.items[0]).toMatchObject({
      shortId: 'A1',
      price: '1990000.00',
      cover: { url: '/seed/haval-jolion.jpg' },
      author: { email: 'user@avto05.ru' },
    });
    expect(result.counts).toEqual({ PUBLISHED: 8, SUBMITTED: 2 });
    expect(result.total).toBe(1);
  });

  it('без фильтров не подставляет status и OR', async () => {
    const { service, findMany } = buildService();

    await service.list({ limit: 25, offset: 0 });

    const where = findMany.mock.calls[0]![0].where as { status?: string; OR?: unknown[] };
    expect(where.status).toBeUndefined();
    expect(where.OR).toBeUndefined();
  });
});
