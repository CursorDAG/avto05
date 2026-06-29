import type { Prisma } from '@avto05/db';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Redis } from 'ioredis';

import { REDIS } from '../../common/redis/redis.module.js';
import { PrismaService } from '../prisma/prisma.service.js';

import {
  mapListingToListItem,
  type ListingListItem,
  type ListingWithPhotos,
} from './listings.mapper.js';
import { isShortId } from './short-id.js';
import {
  compareByScoreDesc,
  scoreSimilar,
  type SimilarCandidate,
  type SimilarTarget,
} from './similar.scoring.js';

export const SIMILAR_DEFAULT_LIMIT = 12;
export const SIMILAR_MIN_LIMIT = 1;
export const SIMILAR_MAX_LIMIT = 24;
export const SIMILAR_CANDIDATE_POOL = 50;
export const SIMILAR_CACHE_TTL_SECONDS = 1800;

export interface SimilarListingItem extends ListingListItem {
  score: number;
}

export interface SimilarListingsResult {
  items: SimilarListingItem[];
  cached: boolean;
  generatedAt: string;
}

interface CachedPayload {
  items: SimilarListingItem[];
  generatedAt: string;
}

@Injectable()
export class ListingSimilarService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async getSimilar(
    idOrShortId: string,
    limit = SIMILAR_DEFAULT_LIMIT,
  ): Promise<SimilarListingsResult> {
    const clampedLimit = clampLimit(limit);
    const seed = await this.findSeed(idOrShortId);

    const cacheKey = this.cacheKey(seed.id, clampedLimit);
    const cachedRaw = await this.redis.get(cacheKey);
    if (cachedRaw) {
      const payload = parseCached(cachedRaw);
      if (payload) {
        return {
          items: payload.items.slice(0, clampedLimit),
          cached: true,
          generatedAt: payload.generatedAt,
        };
      }
    }

    const candidates = await this.loadCandidates(seed);
    const items = rankCandidates(seed, candidates, clampedLimit);

    const generatedAt = new Date().toISOString();
    const payload: CachedPayload = { items, generatedAt };
    await this.redis.set(
      cacheKey,
      JSON.stringify(payload),
      'EX',
      SIMILAR_CACHE_TTL_SECONDS,
    );

    return { items, cached: false, generatedAt };
  }

  private cacheKey(seedId: string, limit: number): string {
    return `listing:similar:${seedId}:${limit}`;
  }

  private async loadCandidates(seed: SeedListing): Promise<ListingWithPhotos[]> {
    const where: Prisma.ListingWhereInput = {
      status: 'PUBLISHED',
      deletedAt: null,
      id: { not: seed.id },
      categoryId: seed.categoryId,
      brandId: seed.brandId,
    };

    return this.prisma.listing.findMany({
      where,
      include: { photos: true },
      take: SIMILAR_CANDIDATE_POOL,
      orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
    });
  }

  private async findSeed(idOrShortId: string): Promise<SeedListing> {
    const where: Prisma.ListingWhereInput = isShortId(idOrShortId)
      ? { OR: [{ id: idOrShortId }, { shortId: idOrShortId }] }
      : { id: idOrShortId };

    const seed = await this.prisma.listing.findFirst({
      where,
      select: {
        id: true,
        status: true,
        deletedAt: true,
        categoryId: true,
        brandId: true,
        modelId: true,
        regionId: true,
        year: true,
        price: true,
      },
    });
    if (!seed || seed.deletedAt || seed.status !== 'PUBLISHED') {
      throw new NotFoundException('Listing not found');
    }
    return {
      id: seed.id,
      categoryId: seed.categoryId,
      brandId: seed.brandId,
      modelId: seed.modelId,
      regionId: seed.regionId,
      year: seed.year,
      price: Number(seed.price.toString()),
    };
  }
}

interface SeedListing {
  id: string;
  categoryId: string;
  brandId: string | null;
  modelId: string | null;
  regionId: string;
  year: number | null;
  price: number;
}

function clampLimit(limit: number): number {
  if (!Number.isFinite(limit)) return SIMILAR_DEFAULT_LIMIT;
  const int = Math.trunc(limit);
  if (int < SIMILAR_MIN_LIMIT) return SIMILAR_MIN_LIMIT;
  if (int > SIMILAR_MAX_LIMIT) return SIMILAR_MAX_LIMIT;
  return int;
}

function parseCached(raw: string): CachedPayload | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === 'object' &&
      'items' in parsed &&
      Array.isArray((parsed as CachedPayload).items) &&
      typeof (parsed as CachedPayload).generatedAt === 'string'
    ) {
      return parsed as CachedPayload;
    }
    return null;
  } catch {
    return null;
  }
}

function toTarget(seed: SeedListing): SimilarTarget {
  return {
    id: seed.id,
    categoryId: seed.categoryId,
    brandId: seed.brandId,
    modelId: seed.modelId,
    regionId: seed.regionId,
    year: seed.year,
    price: seed.price,
  };
}

function toCandidate(listing: ListingWithPhotos): SimilarCandidate {
  return {
    id: listing.id,
    categoryId: listing.categoryId,
    brandId: listing.brandId,
    modelId: listing.modelId,
    regionId: listing.regionId,
    year: listing.year,
    price: Number(listing.price.toString()),
    status: listing.status,
  };
}

function rankCandidates(
  seed: SeedListing,
  candidates: ListingWithPhotos[],
  limit: number,
): SimilarListingItem[] {
  const target = toTarget(seed);
  const scored = candidates.map((listing) => {
    const score = scoreSimilar(target, toCandidate(listing));
    return { listing, score };
  });

  return scored
    .filter(({ score }) => score > 0)
    .sort((a, b) =>
      compareByScoreDesc(
        { score: a.score, id: a.listing.id },
        { score: b.score, id: b.listing.id },
      ),
    )
    .slice(0, limit)
    .map(({ listing, score }) => ({
      ...mapListingToListItem(listing),
      score,
    }));
}
