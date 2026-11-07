import { activePromotions, type PromotionType } from '@avto05/validators';
import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';

import { REDIS } from '../../common/redis/redis.module.js';
import { mapPhoto, type ListingPhotoDto } from '../listings/listings.mapper.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const RECENTLY_VIEWED_MAX_STORED = 100;
export const RECENTLY_VIEWED_TTL_SECONDS = 60 * 60 * 24 * 90; // 90 дней
export const RECENTLY_VIEWED_DEFAULT_LIMIT = 20;
export const RECENTLY_VIEWED_MIN_LIMIT = 1;
export const RECENTLY_VIEWED_MAX_LIMIT = 100;
export const RECENTLY_VIEWED_SYNC_MAX_ITEMS = 100;

export interface RecentlyViewedListItem {
  id: string;
  shortId: string;
  title: string;
  price: string;
  currency: string;
  status: string;
  // [contract-change 2026-10-31] Только активные на момент ответа продвижения;
  // «Срочно» и «ТОП» могут быть в списке одновременно.
  promotions: Array<{ type: PromotionType; until: string }>;
  primaryPhoto: ListingPhotoDto | null;
  viewedAt: string;
}

export interface RecentlyViewedListResult {
  items: RecentlyViewedListItem[];
  total: number;
}

export interface RecentlyViewedSyncInput {
  listingId: string;
  viewedAt: number;
}

@Injectable()
export class RecentlyViewedService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async add(userId: string, listingId: string, now = Date.now()): Promise<void> {
    const key = this.key(userId);
    await this.redis.zadd(key, now, listingId);
    // Храним топ-100 последних просмотров, остальное удаляем.
    await this.redis.zremrangebyrank(key, 0, -RECENTLY_VIEWED_MAX_STORED - 1);
    await this.redis.expire(key, RECENTLY_VIEWED_TTL_SECONDS);
  }

  async list(userId: string, limit: number): Promise<RecentlyViewedListResult> {
    const clamped = clampLimit(limit);
    const key = this.key(userId);
    const total = await this.redis.zcard(key);
    if (total === 0) return { items: [], total: 0 };

    const raw = await this.redis.zrevrange(key, 0, clamped - 1, 'WITHSCORES');
    const pairs: Array<{ id: string; viewedAt: number }> = [];
    for (let i = 0; i < raw.length; i += 2) {
      const id = raw[i];
      const score = raw[i + 1];
      if (typeof id !== 'string' || typeof score !== 'string') continue;
      const ts = Number(score);
      if (!Number.isFinite(ts)) continue;
      pairs.push({ id, viewedAt: ts });
    }
    if (pairs.length === 0) return { items: [], total };

    const ids = pairs.map((p) => p.id);
    const listings = await this.prisma.listing.findMany({
      where: { id: { in: ids }, deletedAt: null },
      include: { photos: true, promotions: true },
    });
    const byId = new Map(listings.map((l) => [l.id, l]));

    const items: RecentlyViewedListItem[] = [];
    for (const { id, viewedAt } of pairs) {
      const listing = byId.get(id);
      if (!listing) continue;
      const photos = [...listing.photos].sort((a, b) => a.sortOrder - b.sortOrder);
      const cover = photos[0] ?? null;
      items.push({
        id: listing.id,
        shortId: listing.shortId,
        title: listing.title,
        price: listing.price.toFixed(2),
        currency: listing.currency,
        status: listing.status,
        promotions: activePromotions(listing.promotions).map(({ type, until }) => ({
          type,
          until: until.toISOString(),
        })),
        primaryPhoto: cover ? mapPhoto(cover) : null,
        viewedAt: new Date(viewedAt).toISOString(),
      });
    }

    return { items, total };
  }

  async removeOne(userId: string, listingId: string): Promise<void> {
    await this.redis.zrem(this.key(userId), listingId);
  }

  async clear(userId: string): Promise<void> {
    await this.redis.del(this.key(userId));
  }

  async sync(
    userId: string,
    items: RecentlyViewedSyncInput[],
  ): Promise<{ merged: number; kept: number }> {
    if (items.length === 0) {
      const kept = await this.redis.zcard(this.key(userId));
      return { merged: 0, kept };
    }

    const key = this.key(userId);
    const before = await this.redis.zcard(key);

    const pipeline = this.redis.multi();
    for (const { listingId, viewedAt } of items) {
      pipeline.zadd(key, viewedAt, listingId);
    }
    pipeline.zremrangebyrank(key, 0, -RECENTLY_VIEWED_MAX_STORED - 1);
    pipeline.expire(key, RECENTLY_VIEWED_TTL_SECONDS);
    await pipeline.exec();

    const after = await this.redis.zcard(key);
    const merged = Math.max(0, after - before);
    return { merged, kept: after };
  }

  private key(userId: string): string {
    return `recent:user:${userId}`;
  }
}

function clampLimit(limit: number): number {
  if (!Number.isFinite(limit)) return RECENTLY_VIEWED_DEFAULT_LIMIT;
  const int = Math.trunc(limit);
  if (int < RECENTLY_VIEWED_MIN_LIMIT) return RECENTLY_VIEWED_MIN_LIMIT;
  if (int > RECENTLY_VIEWED_MAX_LIMIT) return RECENTLY_VIEWED_MAX_LIMIT;
  return int;
}
