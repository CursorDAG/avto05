import type { DealerType, Prisma } from '@avto05/db';
import { Injectable } from '@nestjs/common';

import { BadRequest, Forbidden, NotFound } from '../../common/exceptions/http-problem.js';
import type { AppEnv } from '../../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { resolveAvatarUrl } from '../users/users.dto.js';

export interface DealerListItem {
  userId: string;
  name: string;
  avatarUrl: string | null;
  type: DealerType;
  companyName: string;
  region: string | null;
  city: string | null;
  regionId: string | null;
  listingsCount: number;
  createdAt: string;
}

const SELF_ASSIGNABLE: ReadonlySet<DealerType> = new Set([
  'DEALERSHIP',
  'DISMANTLING',
  'PARTS_SHOP',
]);

const LIMIT_DEFAULT = 20;
const LIMIT_MAX = 100;

@Injectable()
export class DealersService {
  constructor(private readonly prisma: PrismaService) {}

  async updateMyProfileType(userId: string, type: DealerType): Promise<{ type: DealerType }> {
    if (!SELF_ASSIGNABLE.has(type)) {
      throw BadRequest('Этот тип нельзя выставить самостоятельно.', {
        code: 'dealer_type_not_self_assignable',
      });
    }
    const profile = await this.prisma.dealerProfile.findUnique({
      where: { ownerUserId: userId },
      select: { id: true },
    });
    if (!profile) {
      throw Forbidden('Профиль дилера не найден. Только дилеры могут менять тип.', {
        code: 'dealer_profile_required',
      });
    }
    const updated = await this.prisma.dealerProfile.update({
      where: { id: profile.id },
      data: { type },
      select: { type: true },
    });
    return { type: updated.type };
  }

  async getMyProfile(userId: string): Promise<{
    type: DealerType;
    companyName: string;
    status: 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'REJECTED';
  }> {
    const profile = await this.prisma.dealerProfile.findUnique({
      where: { ownerUserId: userId },
      select: { type: true, companyName: true, status: true },
    });
    if (!profile) throw NotFound('Профиль дилера не найден.', { code: 'dealer_profile_not_found' });
    return profile;
  }

  async list(
    env: AppEnv,
    params: { type?: DealerType; regionId?: string; cursor?: string; limit?: number },
  ): Promise<{ items: DealerListItem[]; nextCursor: string | null; limit: number }> {
    const limit = clampLimit(params.limit);

    const where: Prisma.DealerProfileWhereInput = { status: 'ACTIVE' };
    if (params.type) where.type = params.type;

    // Регион хранится как строка на User.region, не как FK. Чтобы не делать
    // join на Listing для одного только regionId, фильтруем по совпадению с
    // User.region (имени) если передан regionId — резолвим в name.
    if (params.regionId) {
      const region = await this.prisma.region.findUnique({
        where: { id: params.regionId },
        select: { name: true },
      });
      if (!region) {
        return { items: [], nextCursor: null, limit };
      }
      where.owner = { region: region.name };
    }

    const rows = await this.prisma.dealerProfile.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
      select: {
        id: true,
        ownerUserId: true,
        type: true,
        companyName: true,
        createdAt: true,
        owner: {
          select: {
            name: true,
            avatarUrl: true,
            region: true,
            city: true,
          },
        },
      },
    });

    const hasMore = rows.length > limit;
    const slice = hasMore ? rows.slice(0, limit) : rows;
    const userIds = slice.map((r) => r.ownerUserId);

    // Подсчёт активных запчасть-листингов на каждого дилера. Используется в
    // карточке /dismantlers и фильтре по типу.
    const counts = userIds.length
      ? await this.prisma.listing.groupBy({
          by: ['authorId'],
          where: {
            authorId: { in: userIds },
            status: 'PUBLISHED',
            kind: 'PART',
            deletedAt: null,
          },
          _count: { _all: true },
        })
      : [];
    const countByUser = new Map<string, number>();
    for (const c of counts) countByUser.set(c.authorId, c._count._all);

    // regionId резолвим обратно по имени (не строгий — может быть null если
    // у пользователя в region записан текст, не совпадающий со словарём).
    const regionNames = Array.from(
      new Set(slice.map((r) => r.owner.region).filter((v): v is string => !!v)),
    );
    const regions = regionNames.length
      ? await this.prisma.region.findMany({
          where: { name: { in: regionNames } },
          select: { id: true, name: true },
        })
      : [];
    const regionIdByName = new Map(regions.map((r) => [r.name, r.id]));

    const items: DealerListItem[] = slice.map((row) => ({
      userId: row.ownerUserId,
      name: row.owner.name,
      avatarUrl: resolveAvatarUrl(env, row.owner.avatarUrl),
      type: row.type,
      companyName: row.companyName,
      region: row.owner.region,
      city: row.owner.city,
      regionId: row.owner.region ? regionIdByName.get(row.owner.region) ?? null : null,
      listingsCount: countByUser.get(row.ownerUserId) ?? 0,
      createdAt: row.createdAt.toISOString(),
    }));

    return {
      items,
      nextCursor: hasMore ? slice[slice.length - 1]!.id : null,
      limit,
    };
  }
}

function clampLimit(v: number | undefined): number {
  if (!Number.isFinite(v) || !v) return LIMIT_DEFAULT;
  return Math.min(LIMIT_MAX, Math.max(1, Math.floor(v as number)));
}
