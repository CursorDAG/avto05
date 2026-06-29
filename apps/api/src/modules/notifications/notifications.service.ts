import {
  DEFAULT_CHANNEL_MATRIX,
  type NotificationDto,
  type NotificationPreferenceDto,
} from '@avto05/validators';
import { Injectable } from '@nestjs/common';
import type { Notification, NotificationPreference } from '@prisma/client';
import type { z } from 'zod';

import { NotFound } from '../../common/exceptions/http-problem.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, cursor?: string, limit = 20): Promise<{
    items: z.infer<typeof NotificationDto>[];
    nextCursor: string | null;
  }> {
    const take = Math.min(Math.max(limit, 1), 50);
    const items = await this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const hasMore = items.length > take;
    const slice = hasMore ? items.slice(0, take) : items;
    return {
      items: slice.map(toDto),
      nextCursor: hasMore ? (slice[slice.length - 1]?.id ?? null) : null,
    };
  }

  async readAll(userId: string): Promise<{ updated: number }> {
    const res = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: res.count };
  }

  async getPreferences(userId: string): Promise<z.infer<typeof NotificationPreferenceDto>> {
    const pref = await this.prisma.notificationPreference.upsert({
      where: { userId },
      create: {
        userId,
        push: true,
        email: true,
        sms: false,
        telegram: false,
        channels: DEFAULT_CHANNEL_MATRIX as unknown as object,
      },
      update: {},
    });
    return toPrefDto(pref);
  }

  async updatePreferences(
    userId: string,
    patch: Partial<z.infer<typeof NotificationPreferenceDto>>,
  ): Promise<z.infer<typeof NotificationPreferenceDto>> {
    const exists = await this.prisma.notificationPreference.findUnique({ where: { userId } });
    if (!exists) await this.getPreferences(userId);

    const updated = await this.prisma.notificationPreference.update({
      where: { userId },
      data: {
        ...(patch.email !== undefined ? { email: patch.email } : {}),
        ...(patch.push !== undefined ? { push: patch.push } : {}),
        ...(patch.sms !== undefined ? { sms: patch.sms } : {}),
        ...(patch.telegram !== undefined ? { telegram: patch.telegram } : {}),
        ...(patch.telegramChatId !== undefined
          ? { telegramChatId: patch.telegramChatId }
          : {}),
        ...(patch.channels !== undefined
          ? { channels: patch.channels as unknown as object }
          : {}),
      },
    });
    return toPrefDto(updated);
  }

  /** Создаёт inbox-запись для всплывающего фида (используется worker'ом перед фан-аутом). */
  async createInbox(input: {
    userId: string;
    type: string;
    title: string;
    body: string;
    meta: Record<string, unknown>;
  }): Promise<Notification> {
    return this.prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body,
        meta: input.meta as object,
      },
    });
  }

  async getOrThrow(id: string, userId: string): Promise<Notification> {
    const n = await this.prisma.notification.findUnique({ where: { id } });
    if (!n || n.userId !== userId) throw NotFound('Notification not found');
    return n;
  }
}

function toDto(n: Notification): z.infer<typeof NotificationDto> {
  return {
    id: n.id,
    type: n.type,
    title: n.title,
    body: n.body,
    meta: (n.meta as Record<string, unknown>) ?? {},
    readAt: n.readAt ? n.readAt.toISOString() : null,
    createdAt: n.createdAt.toISOString(),
  };
}

function toPrefDto(p: NotificationPreference): z.infer<typeof NotificationPreferenceDto> {
  return {
    push: p.push,
    email: p.email,
    sms: p.sms,
    telegram: p.telegram,
    telegramChatId: p.telegramChatId,
    channels: flattenChannels(p.channels),
  };
}

function flattenChannels(raw: unknown): Record<string, boolean> {
  // Текущий контракт NotificationPreferenceDto.channels — Record<string, boolean>.
  // В БД храним матрицу channel→eventType→bool. Для GET сворачиваем по «есть ли
  // хотя бы один true» — UI на /me/notification-preferences разворачивает обратно
  // через PATCH на полную матрицу.
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'boolean') {
      out[key] = value;
    } else if (value && typeof value === 'object') {
      out[key] = Object.values(value as Record<string, unknown>).some(Boolean);
    }
  }
  return out;
}
