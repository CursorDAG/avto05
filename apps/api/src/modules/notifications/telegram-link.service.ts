import { randomBytes } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';

import { BadRequest, NotFound } from '../../common/exceptions/http-problem.js';
import { REDIS } from '../../common/redis/redis.module.js';
import { PrismaService } from '../prisma/prisma.service.js';

const LINK_TTL_SECONDS = 600;
const KEY_PREFIX = 'tg:link:';

@Injectable()
export class TelegramLinkService {
  private readonly logger = new Logger(TelegramLinkService.name);

  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly prisma: PrismaService,
  ) {}

  /** Создаёт одноразовый код привязки. Бот вызывает /auth/telegram/finish с (code, chatId). */
  async start(userId: string): Promise<{ code: string; expiresAt: Date }> {
    const code = generateCode();
    const expiresAt = new Date(Date.now() + LINK_TTL_SECONDS * 1000);
    await this.redis.set(KEY_PREFIX + code, userId, 'EX', LINK_TTL_SECONDS);
    return { code, expiresAt };
  }

  /** Вызывается ботом (через server-to-server endpoint /auth/telegram/finish). */
  async finish(code: string, chatId: string): Promise<{ userId: string }> {
    if (!/^[A-Z0-9]{8}$/.test(code)) {
      throw BadRequest('Некорректный код привязки');
    }
    const key = KEY_PREFIX + code;
    const userId = await this.redis.get(key);
    if (!userId) throw NotFound('Код истёк или не найден');
    await this.redis.del(key);

    await this.prisma.notificationPreference.upsert({
      where: { userId },
      create: {
        userId,
        push: true,
        email: true,
        sms: false,
        telegram: true,
        telegramChatId: chatId,
        channels: {},
      },
      update: { telegram: true, telegramChatId: chatId },
    });
    this.logger.log(`telegram linked userId=${maskId(userId)}`);
    return { userId };
  }
}

function generateCode(): string {
  // 8 символов A-Z0-9. crypto-strong, лёгкий ввод в tg.
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i += 1) {
    out += alphabet[bytes[i]! % alphabet.length];
  }
  return out;
}

function maskId(id: string): string {
  return id.length > 6 ? `${id.slice(0, 4)}***${id.slice(-2)}` : '***';
}
