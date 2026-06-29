import type { User } from '@avto05/db';
import { Injectable, Logger } from '@nestjs/common';

import { NotFound } from '../../common/exceptions/http-problem.js';
import { PrismaService } from '../prisma/prisma.service.js';

import type { UpdateMeInput } from './users.types.js';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getMe(userId: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw NotFound('Пользователь не найден.', { code: 'user_not_found' });
    return user;
  }

  async updateMe(userId: string, patch: UpdateMeInput): Promise<User> {
    // avatarUrl не принимается через /me PATCH — только через /me/avatar/confirm
    // (server side ставит S3-ключ). См. CLAUDE.md / track-A README.
    // Пустые строки нормализуем в null, чтобы можно было «очистить» поле.
    const data: Record<string, unknown> = {};
    if (patch.name !== undefined) data['name'] = patch.name.trim();
    if (patch.region !== undefined) data['region'] = normalizeNullable(patch.region);
    if (patch.city !== undefined) data['city'] = normalizeNullable(patch.city);
    if (Object.keys(data).length === 0) {
      // Идемпотентный no-op: возвращаем текущего пользователя.
      return this.getMe(userId);
    }
    try {
      return await this.prisma.user.update({ where: { id: userId }, data });
    } catch (err) {
      this.logger.warn(`updateMe failed user=${userId}: ${(err as Error).message}`);
      throw err;
    }
  }
}

function normalizeNullable(v: string): string | null {
  const t = v.trim();
  return t.length === 0 ? null : t;
}
