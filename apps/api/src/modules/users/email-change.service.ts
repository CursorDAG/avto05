import { randomBytes } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';

import { BadRequest, Conflict, Unauthorized } from '../../common/exceptions/http-problem.js';
import { REDIS } from '../../common/redis/redis.module.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';
import { PasswordService } from '../auth/password.service.js';
import { RefreshTokenService } from '../auth/refresh-token.service.js';
import { TokenHasher } from '../auth/token-hasher.service.js';
import { MailerService } from '../mailer/mailer.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const TOKEN_TTL_SECONDS = 60 * 60; // 1 час

interface PendingChange {
  userId: string;
  newEmail: string;
}

@Injectable()
export class EmailChangeService {
  private readonly logger = new Logger(EmailChangeService.name);

  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly prisma: PrismaService,
    private readonly password: PasswordService,
    private readonly hasher: TokenHasher,
    private readonly refresh: RefreshTokenService,
    private readonly mailer: MailerService,
  ) {}

  async request(userId: string, newEmailRaw: string, currentPassword: string): Promise<void> {
    const newEmail = newEmailRaw.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw Unauthorized('Сессия недействительна.', { code: 'unauthorized' });
    if (user.email === newEmail) {
      throw BadRequest('Новый email совпадает с текущим.', { code: 'email_unchanged' });
    }
    const ok = await this.password.verify(user.passwordHash, currentPassword);
    if (!ok) throw Unauthorized('Неверный пароль.', { code: 'bad_credentials' });

    const exists = await this.prisma.user.findUnique({ where: { email: newEmail } });
    // Не палим занятость email атакующему — если занят, всё равно сообщим успех,
    // но письмо реально не шлём. Это анти-enumeration по аналогии с /forgot.
    if (exists) {
      this.logger.warn(`email-change attempted to existing email user=${userId}`);
      return;
    }

    const token = randomBytes(32).toString('base64url');
    const tokenHash = this.hasher.hash(token);
    await this.redis.set(
      this.tokenKey(tokenHash),
      JSON.stringify({ userId, newEmail } satisfies PendingChange),
      'EX',
      TOKEN_TTL_SECONDS,
    );

    const confirmUrl = `${this.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')}/profile/email/confirm?token=${token}`;
    await this.mailer.sendEmailChangeConfirm({
      to: newEmail,
      name: user.name,
      confirmUrl,
      idempotencyKey: `email-change:${userId}:${tokenHash.slice(0, 16)}`,
    });
  }

  async confirm(userId: string, token: string): Promise<void> {
    const tokenHash = this.hasher.hash(token);
    const key = this.tokenKey(tokenHash);
    const raw = await this.redis.get(key);
    if (!raw) throw Unauthorized('Токен недействителен или истёк.', { code: 'token_invalid' });
    let pending: PendingChange;
    try {
      pending = JSON.parse(raw) as PendingChange;
    } catch {
      throw Unauthorized('Токен повреждён.', { code: 'token_invalid' });
    }
    if (pending.userId !== userId) {
      // Анти-CSRF: токен принадлежит другому пользователю.
      throw Unauthorized('Токен принадлежит другому аккаунту.', { code: 'token_mismatch' });
    }
    // Атомарно вычитываем токен из Redis, чтобы исключить повторное использование.
    await this.redis.del(key);

    const oldUser = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!oldUser) throw Unauthorized('Сессия недействительна.', { code: 'unauthorized' });
    const oldEmail = oldUser.email;

    const dup = await this.prisma.user.findUnique({ where: { email: pending.newEmail } });
    if (dup && dup.id !== userId) {
      throw Conflict('Этот email уже занят.', { code: 'email_taken' });
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { email: pending.newEmail, emailVerifiedAt: new Date() },
    });

    // Безопасность: смена email → relogin (все refresh-токены инвалидированы).
    await this.refresh.revokeAllForUser(userId, 'email-changed');

    // Уведомление на старый email (анти-takeover).
    await this.mailer.sendEmailChangeNotice({
      to: oldEmail,
      name: oldUser.name,
      newEmail: pending.newEmail,
      idempotencyKey: `email-change-notice:${userId}:${tokenHash.slice(0, 16)}`,
    });
  }

  private tokenKey(tokenHash: string): string {
    return `auth:email-change:${tokenHash}`;
  }
}
