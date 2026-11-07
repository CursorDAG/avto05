// [admin-users] Список пользователей, блокировка и смена роли.
// Смена роли — по контракту SUPERADMIN + MFA; MFA пока нет, поэтому доступ
// ограничен SUPERADMIN (см. docs/API.md). Нельзя снять последнего ADMIN и
// последнего SUPERADMIN.
import { AdminUserListQuery } from '@avto05/validators';
import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, UserRole } from '@prisma/client';
import type { z } from 'zod';

import { Conflict, Forbidden } from '../../../common/exceptions/http-problem.js';
import { AuthRateLimiterService } from '../../auth/auth-rate-limiter.service.js';
import { MfaService } from '../../auth/mfa/mfa.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';

type AdminUserQuery = z.infer<typeof AdminUserListQuery>;

interface BanInput {
  reason: string;
  durationDays?: number;
}

interface ActorMeta {
  ip: string;
  userAgent: string;
}

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mfa: MfaService,
    private readonly rateLimiter: AuthRateLimiterService,
  ) {}

  async list(query: AdminUserQuery) {
    const limit = query.limit;
    const q = query.q?.trim();

    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.role ? { role: query.role } : {}),
      ...(q
        ? {
            OR: [
              { email: { contains: q, mode: 'insensitive' } },
              { name: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, grouped] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          status: true,
          createdAt: true,
          lastSeenAt: true,
          _count: { select: { listings: true, reviewsReceived: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      }),
      this.prisma.user.groupBy({
        by: ['status'],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
    ]);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;

    return {
      items: items.map((user) => ({
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        status: user.status,
        createdAt: user.createdAt,
        lastSeenAt: user.lastSeenAt,
        listingsCount: user._count.listings,
        reviewsCount: user._count.reviewsReceived,
      })),
      page: { nextCursor: hasMore ? (items[items.length - 1]?.id ?? null) : null, limit },
      counts: Object.fromEntries(grouped.map((row) => [row.status, row._count._all])),
    };
  }

  async ban(actorId: string, userId: string, input: BanInput, meta: ActorMeta) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, status: true },
    });
    if (!user) throw new NotFoundException('User not found');
    if (user.status === 'BANNED') {
      throw Conflict('Пользователь уже заблокирован.', { code: 'already_banned' });
    }

    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { status: 'BANNED' } }),
      // Бан должен выкидывать из всех сессий: refresh-токены отзываем.
      this.prisma.refreshToken.deleteMany({ where: { userId } }),
      this.prisma.adminAction.create({
        data: {
          actorId,
          action: 'user.ban',
          targetType: 'User',
          targetId: userId,
          payload: { reason: input.reason, durationDays: input.durationDays ?? null },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      }),
    ]);

    return { ok: true as const };
  }

  async changeRole(
    actorId: string,
    userId: string,
    role: UserRole,
    meta: ActorMeta,
    mfaCode?: string,
  ) {
    // Контракт: смена ролями только «SUPERADMIN + MFA». Пока суперадмин не
    // настроил второй фактор, операция недоступна — иначе MFA обходится.
    await this.assertActorMfa(actorId, mfaCode, meta.ip);

    if (actorId === userId) {
      throw Conflict('Нельзя менять роль самому себе.', { code: 'self_role_change' });
    }

    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, role: true },
    });
    if (!user) throw new NotFoundException('User not found');

    if (user.role === 'ADMIN' && role !== 'ADMIN') {
      const admins = await this.prisma.user.count({
        where: { role: 'ADMIN', status: 'ACTIVE', deletedAt: null },
      });
      if (admins <= 1) {
        throw Conflict('Нельзя снять последнего администратора.', { code: 'last_admin' });
      }
    }

    if (user.role === 'SUPERADMIN' && role !== 'SUPERADMIN') {
      const superadmins = await this.prisma.user.count({
        where: { role: 'SUPERADMIN', status: 'ACTIVE', deletedAt: null },
      });
      if (superadmins <= 1) {
        throw Conflict('Нельзя снять последнего суперадминистратора.', {
          code: 'last_superadmin',
        });
      }
    }

    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { role } }),
      // Повышение/понижение прав — повод разлогинить: старые JWT несут старую роль.
      this.prisma.refreshToken.deleteMany({ where: { userId } }),
      this.prisma.adminAction.create({
        data: {
          actorId,
          action: 'user.role',
          targetType: 'User',
          targetId: userId,
          payload: { from: user.role, to: role },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      }),
    ]);

    return { ok: true as const, role };
  }

  private async assertActorMfa(actorId: string, code: string | undefined, ip: string): Promise<void> {
    const enabled = await this.mfa.isEnabled(actorId);
    if (!enabled) {
      throw Forbidden('Для смены ролей включите MFA в разделе «Безопасность».', {
        code: 'mfa_setup_required',
      });
    }
    const trimmed = code?.trim();
    if (!trimmed) {
      throw Forbidden('Введите код из приложения-аутентификатора.', { code: 'mfa_required' });
    }
    // Тот же scope 'mfa', что и у /me/mfa/*: перебор кодов на смене роли тоже
    // ограничен (иначе 6 цифр можно перебирать через этот эндпоинт).
    await this.rateLimiter.assert('mfa', ip, actorId);
    const valid = await this.mfa.verify(actorId, trimmed);
    if (!valid) {
      throw Forbidden('Неверный или уже использованный код MFA.', { code: 'mfa_invalid' });
    }
  }

  async unban(actorId: string, userId: string, meta: ActorMeta) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, status: true },
    });
    if (!user) throw new NotFoundException('User not found');
    if (user.status !== 'BANNED') {
      throw Conflict('Пользователь не заблокирован.', { code: 'not_banned' });
    }

    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { status: 'ACTIVE' } }),
      this.prisma.adminAction.create({
        data: {
          actorId,
          action: 'user.unban',
          targetType: 'User',
          targetId: userId,
          payload: {},
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
      }),
    ]);

    return { ok: true as const };
  }
}
