import {
  DeviceDto,
  RegisterDeviceRequest,
  WebPushSubscriptionDto,
} from '@avto05/validators';
import { Injectable } from '@nestjs/common';
import type { DeviceToken } from '@prisma/client';
import type { z } from 'zod';

import { BadRequest, Forbidden, NotFound } from '../../common/exceptions/http-problem.js';
import { PrismaService } from '../prisma/prisma.service.js';

type RegisterInput = z.infer<typeof RegisterDeviceRequest>;

@Injectable()
export class DevicesService {
  constructor(private readonly prisma: PrismaService) {}

  async register(userId: string, input: RegisterInput): Promise<z.infer<typeof DeviceDto>> {
    const platform = input.platform;
    const token = input.token.trim();
    if (!token) throw BadRequest('Empty token');

    if (platform === 'WEB') {
      const sub = WebPushSubscriptionDto.safeParse(safeJson(token));
      if (!sub.success) {
        throw BadRequest('Web push token must be JSON-encoded PushSubscription', {
          code: 'invalid_web_push_token',
        });
      }
    }

    const now = new Date();
    const existing = await this.prisma.deviceToken.findUnique({ where: { token } });
    if (existing && existing.userId !== userId) {
      // Перепривязка чужого токена — реальный кейс, когда юзер залогинился на чужом устройстве.
      // Удаляем старую привязку, создаём новую.
      await this.prisma.deviceToken.delete({ where: { id: existing.id } });
    }

    const upserted = await this.prisma.deviceToken.upsert({
      where: { token },
      create: {
        userId,
        platform,
        token,
        appVersion: input.appVersion ?? null,
        lastSeen: now,
      },
      update: {
        userId,
        platform,
        appVersion: input.appVersion ?? null,
        lastSeen: now,
      },
    });
    return toDto(upserted);
  }

  async list(userId: string): Promise<z.infer<typeof DeviceDto>[]> {
    const items = await this.prisma.deviceToken.findMany({
      where: { userId },
      orderBy: { lastSeen: 'desc' },
    });
    return items.map(toDto);
  }

  async remove(userId: string, deviceId: string): Promise<void> {
    const device = await this.prisma.deviceToken.findUnique({ where: { id: deviceId } });
    if (!device) throw NotFound('Device not found');
    if (device.userId !== userId) throw Forbidden('Not your device');
    await this.prisma.deviceToken.delete({ where: { id: deviceId } });
  }
}

function toDto(d: DeviceToken): z.infer<typeof DeviceDto> {
  return {
    id: d.id,
    platform: d.platform as 'IOS' | 'ANDROID' | 'WEB',
    appVersion: d.appVersion,
    lastSeen: d.lastSeen.toISOString(),
    createdAt: d.createdAt.toISOString(),
  };
}

function safeJson(input: string): unknown {
  try {
    return JSON.parse(input);
  } catch {
    return null;
  }
}
