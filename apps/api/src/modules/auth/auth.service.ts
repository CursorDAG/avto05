import { randomUUID } from 'node:crypto';

import { OtpChannel, OtpPurpose, UserStatus, type User } from '@avto05/db';
import {
  type LoginRequest,
  type PasswordChangeRequest,
  type PasswordForgotRequest,
  type PasswordResetRequest,
  type RegisterRequest,
  type EmailResendRequest,
  type EmailVerifyRequest,
} from '@avto05/validators';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { z } from 'zod';

import { BadRequest, Unauthorized } from '../../common/exceptions/http-problem.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';
import { MailerService } from '../mailer/mailer.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

import { AuthRateLimiterService } from './auth-rate-limiter.service.js';
import { CaptchaService } from './captcha.service.js';
import { MxCheckService } from './mx-check.service.js';
import { PasswordService } from './password.service.js';
import { RefreshTokenService, type RefreshContext } from './refresh-token.service.js';
import { TokenHasher } from './token-hasher.service.js';

interface AccessTokenPayload {
  sub: string;
  email: string;
  role: User['role'];
  emailVerifiedAt: string | null;
  typ: 'access';
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
  expiresIn: number;
  user: User;
}

const PASSWORD_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 час
const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24 часа
const ACCESS_TTL_DEFAULT_SECONDS = 15 * 60;

function ttlToSeconds(ttl: string): number {
  const m = /^(\d+)(s|m|h|d)$/.exec(ttl);
  if (!m) return ACCESS_TTL_DEFAULT_SECONDS;
  const n = Number(m[1]);
  const unit = m[2];
  return unit === 's' ? n : unit === 'm' ? n * 60 : unit === 'h' ? n * 3600 : n * 86_400;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly accessTtlSeconds: number;

  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly password: PasswordService,
    private readonly hasher: TokenHasher,
    private readonly captcha: CaptchaService,
    private readonly rateLimiter: AuthRateLimiterService,
    private readonly mailer: MailerService,
    private readonly mx: MxCheckService,
    private readonly refresh: RefreshTokenService,
  ) {
    this.accessTtlSeconds = ttlToSeconds(env.JWT_ACCESS_TTL);
  }

  async register(
    body: z.infer<typeof RegisterRequest>,
    ctx: RefreshContext,
  ): Promise<{ userId: string; emailVerificationRequired: true }> {
    const email = normalizeEmail(body.email);
    await this.rateLimiter.assert('register', ctx.ip, email);
    await this.captcha.assertValid(body.captchaToken);

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      // Повторная регистрация неподтверждённого адреса — это фактически
      // «пришлите письмо ещё раз». Без повторной отправки пользователь,
      // чьё первое письмо потерялось, навсегда оставался в PENDING_EMAIL.
      if (existing.status === UserStatus.PENDING_EMAIL && !existing.emailVerifiedAt) {
        const recent = await this.prisma.otpAttempt.findFirst({
          where: {
            userId: existing.id,
            purpose: OtpPurpose.EMAIL_VERIFICATION,
          },
          orderBy: { createdAt: 'desc' },
          select: { createdAt: true },
        });
        const tooSoon = recent && Date.now() - recent.createdAt.getTime() < 5 * 60 * 1000;
        if (!tooSoon) {
          await this.sendEmailVerification(existing);
        }
      }
      return { userId: randomUUID(), emailVerificationRequired: true };
    }

    const passwordHash = await this.password.hash(body.password);
    const name = body.name?.trim() || email.split('@')[0]!.slice(0, 32);

    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        name,
        status: UserStatus.PENDING_EMAIL,
      },
    });

    // [promo-credits] Приветственный пакет: 2 «Срочно» + 1 «ТОП».
    // Не блокируем регистрацию, если начисление не удалось.
    try {
      await this.prisma.promotionCredit.createMany({
        data: [
          {
            userId: user.id,
            type: 'URGENT',
            quantity: 2,
            source: 'SIGNUP_BONUS',
            note: 'Приветственный бонус',
          },
          {
            userId: user.id,
            type: 'TOP',
            quantity: 1,
            source: 'SIGNUP_BONUS',
            note: 'Приветственный бонус',
          },
        ],
      });
    } catch (err) {
      this.logger.warn(`signup credits failed userId=${user.id}: ${(err as Error).message}`);
    }

    void this.mx.enqueue(email, user.id).catch((err) => {
      this.logger.warn(`mx-check enqueue failed userId=${user.id}: ${(err as Error).message}`);
    });

    await this.sendEmailVerification(user);

    return { userId: user.id, emailVerificationRequired: true };
  }

  async login(body: z.infer<typeof LoginRequest>, ctx: RefreshContext): Promise<AuthResult> {
    const email = normalizeEmail(body.email);
    await this.rateLimiter.assert('login', ctx.ip, email);
    await this.captcha.assertValid(body.captchaToken);

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.status === UserStatus.DELETED) {
      // Постоянное время ответа — выполняем фейковый verify, чтобы не светить факт существования email.
      await this.password.verify(
        '$argon2id$v=19$m=19456,t=2,p=1$YWFhYWFhYWFhYWFhYWFhYQ$Tt8OAXZ8NkW2bD+nBfOaFXrPAVxcj1nFK0HX2Yt0E2k',
        body.password,
      );
      throw Unauthorized('Неверный email или пароль.', { code: 'invalid_credentials' });
    }
    if (user.status === UserStatus.BANNED) {
      throw Unauthorized('Аккаунт заблокирован.', { code: 'banned' });
    }

    const ok = await this.password.verify(user.passwordHash, body.password);
    if (!ok) {
      throw Unauthorized('Неверный email или пароль.', { code: 'invalid_credentials' });
    }

    if (this.password.needsRehash(user.passwordHash)) {
      const newHash = await this.password.hash(body.password);
      await this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash },
      });
    }

    const issued = await this.refresh.issue(user.id, ctx);
    // Сбрасываем login rate-limit на успешной аутентификации — счётчик попыток
    // защищает от бруте-форса, после подтверждённой identity он не нужен.
    await this.rateLimiter.reset('login', ctx.ip, email);
    return this.assemble(user, issued);
  }

  async refreshSession(rawToken: string, ctx: RefreshContext): Promise<AuthResult> {
    const rotated = await this.refresh.rotate(rawToken, ctx);
    const user = await this.prisma.user.findUnique({ where: { id: rotated.userId } });
    if (!user) {
      throw Unauthorized('User no longer exists.', { code: 'user_gone' });
    }
    return this.assemble(user, rotated);
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    await this.refresh.revoke(rawToken);
  }

  async getMe(userId: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw Unauthorized('User not found.');
    return user;
  }

  async verifyEmail(body: z.infer<typeof EmailVerifyRequest>): Promise<void> {
    const tokenHash = this.hasher.hash(body.token);
    const attempt = await this.prisma.otpAttempt.findFirst({
      where: {
        purpose: OtpPurpose.EMAIL_VERIFICATION,
        codeHash: tokenHash,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!attempt) {
      throw BadRequest('Ссылка недействительна.', { code: 'token_invalid' });
    }
    if (attempt.expiresAt.getTime() < Date.now()) {
      throw BadRequest('Срок действия ссылки истёк.', { code: 'token_expired' });
    }
    if (!attempt.userId) {
      throw BadRequest('Ссылка не привязана к пользователю.', { code: 'token_orphan' });
    }
    const userId = attempt.userId;

    const now = new Date();
    const consumed = await this.prisma.$transaction(async (tx) => {
      const result = await tx.otpAttempt.updateMany({
        where: { id: attempt.id, consumedAt: null },
        data: { consumedAt: now, attemptsLeft: 0 },
      });
      if (result.count !== 1) return false;
      await tx.user.update({
        where: { id: userId },
        data: {
          emailVerifiedAt: now,
          status: UserStatus.ACTIVE,
        },
      });
      return true;
    });
    if (!consumed) {
      throw BadRequest('Ссылка недействительна.', { code: 'token_invalid' });
    }
  }

  async resendEmailVerification(
    body: z.infer<typeof EmailResendRequest>,
    ip: string,
  ): Promise<void> {
    const email = normalizeEmail(body.email);
    await this.rateLimiter.assert('resend', ip, email);
    await this.captcha.assertValid(body.captchaToken);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.emailVerifiedAt || user.status === UserStatus.DELETED) {
      // Не разглашаем существование email.
      return;
    }
    await this.sendEmailVerification(user);
  }

  async resendMyEmailVerification(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.emailVerifiedAt || user.status === UserStatus.DELETED) return;
    const recent = await this.prisma.otpAttempt.findFirst({
      where: {
        userId: user.id,
        purpose: OtpPurpose.EMAIL_VERIFICATION,
      },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    if (recent && Date.now() - recent.createdAt.getTime() < 2 * 60 * 1000) return;
    await this.sendEmailVerification(user);
  }

  async forgotPassword(body: z.infer<typeof PasswordForgotRequest>, ip: string): Promise<void> {
    const email = normalizeEmail(body.email);
    await this.rateLimiter.assert('forgot', ip, email);
    await this.captcha.assertValid(body.captchaToken);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.status === UserStatus.DELETED) {
      return;
    }
    const token = this.hasher.generate();
    const tokenHash = this.hasher.hash(token);

    const attempt = await this.prisma.otpAttempt.create({
      data: {
        userId: user.id,
        purpose: OtpPurpose.PASSWORD_RESET,
        channel: OtpChannel.EMAIL,
        target: email,
        codeHash: tokenHash,
        expiresAt: new Date(Date.now() + PASSWORD_TOKEN_TTL_MS),
        attemptsLeft: 1,
        ip,
      },
      select: { id: true },
    });

    // Страница сброса живёт на /reset (apps/web/src/app/(auth)/reset), а не
    // /auth/reset: со старым префиксом письмо вело на 404.
    const url = `${this.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')}/reset?token=${token}`;
    await this.mailer.sendPasswordReset({
      to: email,
      name: user.name,
      resetUrl: url,
      idempotencyKey: attempt.id,
    });
  }

  async resetPassword(body: z.infer<typeof PasswordResetRequest>): Promise<void> {
    const tokenHash = this.hasher.hash(body.token);
    const attempt = await this.prisma.otpAttempt.findFirst({
      where: {
        purpose: OtpPurpose.PASSWORD_RESET,
        codeHash: tokenHash,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!attempt) {
      throw BadRequest('Ссылка для сброса недействительна.', { code: 'token_invalid' });
    }
    if (attempt.expiresAt.getTime() < Date.now() || attempt.attemptsLeft <= 0) {
      throw BadRequest('Срок действия ссылки истёк.', { code: 'token_expired' });
    }
    if (!attempt.userId) {
      throw BadRequest('Ссылка не привязана к пользователю.', { code: 'token_orphan' });
    }

    const newHash = await this.password.hash(body.newPassword);
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.otpAttempt.update({
        where: { id: attempt.id },
        data: { consumedAt: now, attemptsLeft: 0 },
      }),
      this.prisma.user.update({
        where: { id: attempt.userId },
        data: { passwordHash: newHash },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: attempt.userId, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);

    const user = await this.prisma.user.findUnique({ where: { id: attempt.userId } });
    if (user) {
      await this.mailer
        .sendPasswordChanged({
          to: user.email,
          name: user.name,
          idempotencyKey: `reset:${attempt.id}`,
        })
        .catch((err) => {
          this.logger.warn(`password-changed mail failed: ${(err as Error).message}`);
        });
    }
  }

  async changePassword(userId: string, body: z.infer<typeof PasswordChangeRequest>): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw Unauthorized('User not found.');
    const ok = await this.password.verify(user.passwordHash, body.currentPassword);
    if (!ok) {
      throw BadRequest('Текущий пароль неверен.', { code: 'invalid_current_password' });
    }
    if (body.currentPassword === body.newPassword) {
      throw BadRequest('Новый пароль должен отличаться от текущего.', {
        code: 'password_same_as_old',
      });
    }
    const newHash = await this.password.hash(body.newPassword);
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash: newHash },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);
    await this.mailer
      .sendPasswordChanged({
        to: user.email,
        name: user.name,
        idempotencyKey: `change:${userId}:${now.getTime()}`,
      })
      .catch((err) => this.logger.warn(`password-changed mail failed: ${(err as Error).message}`));
  }

  private async sendEmailVerification(user: User): Promise<void> {
    await this.prisma.otpAttempt.updateMany({
      where: {
        userId: user.id,
        purpose: OtpPurpose.EMAIL_VERIFICATION,
        consumedAt: null,
      },
      data: { consumedAt: new Date(), attemptsLeft: 0 },
    });
    const token = this.hasher.generate();
    const tokenHash = this.hasher.hash(token);
    const attempt = await this.prisma.otpAttempt.create({
      data: {
        userId: user.id,
        purpose: OtpPurpose.EMAIL_VERIFICATION,
        channel: OtpChannel.EMAIL,
        target: user.email,
        codeHash: tokenHash,
        expiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_MS),
        attemptsLeft: 1,
        ip: '0.0.0.0',
      },
      select: { id: true },
    });
    const url = `${this.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')}/verify-email?token=${encodeURIComponent(token)}`;
    await this.mailer.sendEmailVerification({
      to: user.email,
      name: user.name,
      verifyUrl: url,
      idempotencyKey: attempt.id,
    });
  }

  private async assemble(
    user: User,
    refresh: { token: string; expiresAt: Date },
  ): Promise<AuthResult> {
    const accessPayload: AccessTokenPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
      typ: 'access',
    };
    const accessToken = await this.jwt.signAsync(accessPayload, {
      secret: this.env.JWT_SECRET,
      expiresIn: this.env.JWT_ACCESS_TTL as `${number}${'s' | 'm' | 'h' | 'd'}`,
    });
    return {
      accessToken,
      refreshToken: refresh.token,
      refreshExpiresAt: refresh.expiresAt,
      expiresIn: this.accessTtlSeconds,
      user,
    };
  }
}
