import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto';

import { OtpChannel, OtpPurpose } from '@avto05/db';
import type { VerifiedPhoneDto as VerifiedPhoneDtoSchema } from '@avto05/validators';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { z } from 'zod';

import {
  BadRequest,
  Forbidden,
  NotFound,
  ServiceUnavailable,
  TooManyRequests,
} from '../../common/exceptions/http-problem.js';
import { REDIS } from '../../common/redis/redis.module.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';
import { AuthRateLimiterService } from '../auth/auth-rate-limiter.service.js';
import { MailerService } from '../mailer/mailer.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

import { GreenApiService } from './green-api.service.js';
import { WHATSAPP_OTP_TEMPLATE } from './templates/whatsapp-otp.js';

export interface StartInput {
  userId: string;
  phone: string;
  listingId?: string;
  ip: string;
  preferEmail?: boolean;
}

export interface StartResult {
  requestId: string;
  channel: OtpChannel;
  maskedTarget: string;
  resendAvailableInSec: number;
  fallbackAvailable: 'email' | null;
}

export interface ConfirmResult {
  verifiedPhoneId: string;
  phone: string;
}

@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly prisma: PrismaService,
    private readonly rateLimiter: AuthRateLimiterService,
    private readonly greenApi: GreenApiService,
    private readonly mailer: MailerService,
  ) {}

  async start(input: StartInput): Promise<StartResult> {
    const phone = normalizePhone(input.phone);
    if (!phone) throw BadRequest('Невалидный телефон.', { code: 'phone_invalid' });

    const phoneHash = this.hashPhone(phone);
    await this.assertRateLimits(phoneHash, input.ip);
    await this.assertCooldown(phoneHash);

    const code = randomCode6();
    const codeHash = this.hashCode(code, phone, input.userId);
    const expiresAt = new Date(Date.now() + this.env.PHONE_OTP_TTL_SECONDS * 1000);

    const { channel, fallbackAvailable } = await this.deliver(input, phone, code);

    const otp = await this.prisma.otpAttempt.create({
      data: {
        userId: input.userId,
        purpose: OtpPurpose.PHONE_VERIFICATION,
        channel,
        target: phone,
        codeHash,
        expiresAt,
        attemptsLeft: this.env.PHONE_OTP_MAX_ATTEMPTS,
        ip: input.ip,
        linkedListingId: input.listingId,
      },
    });

    await this.redis.set(
      this.cooldownKey(phoneHash),
      '1',
      'EX',
      this.env.PHONE_OTP_RESEND_COOLDOWN_SECONDS,
    );

    return {
      requestId: otp.id,
      channel,
      maskedTarget: maskPhone(phone),
      resendAvailableInSec: this.env.PHONE_OTP_RESEND_COOLDOWN_SECONDS,
      fallbackAvailable,
    };
  }

  async confirm(userId: string, requestId: string, code: string): Promise<ConfirmResult> {
    const otp = await this.prisma.otpAttempt.findUnique({ where: { id: requestId } });
    if (!otp || otp.purpose !== OtpPurpose.PHONE_VERIFICATION) {
      throw NotFound('Запрос не найден.', { code: 'otp_not_found' });
    }
    if (otp.userId !== userId) {
      throw Forbidden('Чужой запрос верификации.', { code: 'otp_foreign' });
    }
    if (otp.consumedAt) {
      throw BadRequest('Код уже использован.', { code: 'otp_consumed' });
    }
    if (otp.expiresAt.getTime() < Date.now()) {
      throw BadRequest('Срок действия кода истёк — запросите новый.', { code: 'otp_expired' });
    }
    if (otp.attemptsLeft <= 0) {
      throw TooManyRequests('Превышено число попыток — запросите новый код.', {
        code: 'otp_attempts_exhausted',
      });
    }

    const expected = this.hashCode(code, otp.target, userId);
    const actual = otp.codeHash;
    const ok =
      expected.length === actual.length &&
      timingSafeEqual(Buffer.from(expected), Buffer.from(actual));

    if (!ok) {
      await this.prisma.otpAttempt.update({
        where: { id: requestId },
        data: { attemptsLeft: { decrement: 1 } },
      });
      throw BadRequest('Неверный код.', { code: 'otp_invalid' });
    }

    const now = new Date();
    const verifiedPhone = await this.prisma.$transaction(async (tx) => {
      await tx.otpAttempt.update({ where: { id: requestId }, data: { consumedAt: now } });
      return tx.verifiedPhone.upsert({
        where: { userId_phone: { userId, phone: otp.target } },
        update: { verifiedAt: now, verifiedVia: otp.channel },
        create: {
          userId,
          phone: otp.target,
          verifiedAt: now,
          verifiedVia: otp.channel,
          isPrimary: false,
        },
      });
    });

    return { verifiedPhoneId: verifiedPhone.id, phone: otp.target };
  }

  async resend(
    userId: string,
    requestId: string,
    ip: string,
    useEmailFallback: boolean,
  ): Promise<{ requestId: string; channel: OtpChannel; resendAvailableInSec: number }> {
    const prev = await this.prisma.otpAttempt.findUnique({ where: { id: requestId } });
    if (!prev || prev.purpose !== OtpPurpose.PHONE_VERIFICATION) {
      throw NotFound('Запрос не найден.', { code: 'otp_not_found' });
    }
    if (prev.userId !== userId) {
      throw Forbidden('Чужой запрос верификации.', { code: 'otp_foreign' });
    }
    const fresh = await this.start({
      userId,
      phone: prev.target,
      listingId: prev.linkedListingId ?? undefined,
      ip,
      preferEmail: useEmailFallback,
    });
    return {
      requestId: fresh.requestId,
      channel: fresh.channel,
      resendAvailableInSec: fresh.resendAvailableInSec,
    };
  }

  async hasVerifiedPhone(userId: string): Promise<boolean> {
    const count = await this.prisma.verifiedPhone.count({ where: { userId } });
    return count > 0;
  }

  // [contract-change 2026-12-03] Список номеров нужен форме объявления, чтобы
  // подставить подтверждённый номер в необязательное поле телефона.
  async listVerifiedPhones(userId: string): Promise<Array<z.infer<typeof VerifiedPhoneDtoSchema>>> {
    const rows = await this.prisma.verifiedPhone.findMany({
      where: { userId },
      orderBy: [{ isPrimary: 'desc' }, { verifiedAt: 'desc' }],
      select: {
        id: true,
        phone: true,
        verifiedAt: true,
        verifiedVia: true,
        isPrimary: true,
      },
    });
    return rows.map((row) => ({
      ...row,
      verifiedAt: row.verifiedAt.toISOString(),
    }));
  }

  async removeVerifiedPhone(userId: string, id: string): Promise<void> {
    const removed = await this.prisma.verifiedPhone.deleteMany({ where: { id, userId } });
    if (removed.count === 0) {
      throw NotFound('Номер не найден.', { code: 'verified_phone_not_found' });
    }
  }

  // ---------- private ----------

  private async deliver(
    input: StartInput,
    phone: string,
    code: string,
  ): Promise<{ channel: OtpChannel; fallbackAvailable: 'email' | null }> {
    const user = await this.prisma.user.findUnique({ where: { id: input.userId } });
    if (!user) throw Forbidden('Сессия недействительна.', { code: 'unauthorized' });
    const emailAvailable = !!user.emailVerifiedAt;

    if (input.preferEmail) {
      if (!emailAvailable) {
        throw ServiceUnavailable('Email-fallback недоступен — email не подтверждён.', {
          code: 'verification_unavailable',
        });
      }
      await this.mailer.sendVerificationOtp({
        to: user.email,
        name: user.name,
        code,
        idempotencyKey: `phone-verify:${input.userId}:${this.hashPhone(phone)}:${code}`,
      });
      return { channel: OtpChannel.EMAIL, fallbackAvailable: null };
    }

    try {
      await this.greenApi.send(phone, WHATSAPP_OTP_TEMPLATE(code));
      return { channel: OtpChannel.WHATSAPP, fallbackAvailable: emailAvailable ? 'email' : null };
    } catch (err) {
      this.logger.warn(`green-api unavailable, trying email fallback: ${(err as Error).message}`);
      if (!emailAvailable) {
        throw ServiceUnavailable(
          'WhatsApp временно недоступен, email не подтверждён — повторите позже.',
          { code: 'verification_unavailable' },
        );
      }
      await this.mailer.sendVerificationOtp({
        to: user.email,
        name: user.name,
        code,
        idempotencyKey: `phone-verify:${input.userId}:${this.hashPhone(phone)}:${code}`,
      });
      return { channel: OtpChannel.EMAIL, fallbackAvailable: null };
    }
  }

  private async assertRateLimits(phoneHash: string, ip: string): Promise<void> {
    // Используем существующий AuthRateLimiterService: 1-й параметр scope, далее
    // IP и identity — здесь identity = phoneHash. Двойной счётчик: hour + day.
    await this.rateLimiter.assert('phone-verify', ip, phoneHash);
    await this.rateLimiter.assert('phone-verify-day', ip, phoneHash);
  }

  private async assertCooldown(phoneHash: string): Promise<void> {
    const exists = await this.redis.get(this.cooldownKey(phoneHash));
    if (exists) {
      throw TooManyRequests('Подождите перед повторной отправкой.', {
        code: 'rate_limited',
        detail: `retry-after=${this.env.PHONE_OTP_RESEND_COOLDOWN_SECONDS}s`,
      });
    }
  }

  private cooldownKey(phoneHash: string): string {
    return `otp:phone:cooldown:${phoneHash}`;
  }

  private hashPhone(phone: string): string {
    return createHash('sha256').update(phone).digest('hex').slice(0, 32);
  }

  // HMAC-SHA256(secret, phone||userId||code) — пеппер защищает от offline
  // brute-force, привязка userId+phone — от смешивания OTP двух устройств.
  private hashCode(code: string, phone: string, userId: string): string {
    return createHmac('sha256', this.env.PHONE_OTP_PEPPER)
      .update(`${phone}|${userId}|${code}`)
      .digest('hex');
  }
}

export function normalizePhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^\+?[1-9]\d{6,14}$/.test(trimmed)) return null;
  return trimmed.startsWith('+') ? trimmed : `+${trimmed}`;
}

export function maskPhone(phone: string): string {
  const last2 = phone.slice(-2);
  return `${phone.slice(0, 2)}***${last2}`;
}

function randomCode6(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}
