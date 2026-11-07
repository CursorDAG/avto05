// [admin-listings] Полный список объявлений для админки: любой статус + поиск.
// Публичный GET /listings отдаёт только PUBLISHED и не видит очередь модерации.
import { AdminListingListQuery } from '@avto05/validators';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { z } from 'zod';

import { PrismaService } from '../../prisma/prisma.service.js';

type AdminListingQuery = z.infer<typeof AdminListingListQuery>;

@Injectable()
export class AdminListingsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: AdminListingQuery) {
    const limit = query.limit;
    const offset = query.offset;
    const q = query.q?.trim();

    const where: Prisma.ListingWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: 'insensitive' } },
              { shortId: { equals: q.toUpperCase() } },
              { author: { email: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [items, total, grouped] = await Promise.all([
      this.prisma.listing.findMany({
        where,
        select: {
          id: true,
          shortId: true,
          title: true,
          price: true,
          currency: true,
          status: true,
          kind: true,
          year: true,
          mileage: true,
          cityName: true,
          regionName: true,
          createdAt: true,
          publishedAt: true,
          moderatedAt: true,
          rejectReason: true,
          fraudScore: true,
          author: { select: { id: true, email: true, role: true } },
          moderator: { select: { email: true } },
          photos: { select: { url: true }, orderBy: { createdAt: 'asc' }, take: 1 },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      this.prisma.listing.count({ where }),
      // Счётчики по статусам считаем без фильтра поиска — это табы-навигация.
      this.prisma.listing.groupBy({
        by: ['status'],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
    ]);

    return {
      items: items.map((item) => ({
        id: item.id,
        shortId: item.shortId,
        title: item.title,
        price: item.price.toString(),
        currency: item.currency,
        status: item.status,
        kind: item.kind,
        year: item.year,
        mileage: item.mileage,
        cityName: item.cityName,
        regionName: item.regionName,
        createdAt: item.createdAt,
        publishedAt: item.publishedAt,
        moderatedAt: item.moderatedAt,
        rejectReason: item.rejectReason,
        fraudScore: item.fraudScore,
        cover: item.photos[0] ? { url: item.photos[0].url } : null,
        author: item.author,
        moderatedByEmail: item.moderator?.email ?? null,
      })),
      total,
      limit,
      offset,
      counts: Object.fromEntries(grouped.map((row) => [row.status, row._count._all])),
    };
  }
}
