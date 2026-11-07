import { Inject, Injectable, Logger } from '@nestjs/common';

import {
  BadRequest,
  Conflict,
  NotFound,
  Unauthorized,
} from '../../../common/exceptions/http-problem.js';
import { ENV } from '../../../config/config.module.js';
import type { AppEnv } from '../../../config/env.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { PasswordService } from '../password.service.js';

import { decryptSecret, encryptSecret, hashRecoveryCode } from './secret-box.js';
import {
  TOTP_DIGITS,
  generateRecoveryCodes,
  generateTotpSecret,
  otpauthUrl,
  verifyTotp,
} from './totp.js';

const ISSUER = 'Avto05.ru';
const RECOVERY_CODES_COUNT = 10;

export interface MfaStatus {
  enabled: boolean;
  enabledAt: string | null;
  recoveryCodesLeft: number;
}

export interface MfaSetup {
  secret: string;
  otpauthUrl: string;
}

// [mfa] Второй фактор для чувствительных операций (сейчас — смена ролей).
// Секрет шифруется ключом из env, recovery-коды хранятся хешами, mfaLastStep
// запрещает повторно использовать один и тот же TOTP-код.
@Injectable()
export class MfaService {
  private readonly logger = new Logger(MfaService.name);

  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    private readonly prisma: PrismaService,
    private readonly password: PasswordService,
  ) {}

  async status(userId: string): Promise<MfaStatus> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { mfaEnabledAt: true, mfaSecretEnc: true, mfaRecoveryHashes: true },
    });
    if (!user) throw NotFound('Пользователь не найден.');
    return {
      enabled: Boolean(user.mfaEnabledAt && user.mfaSecretEnc),
      enabledAt: user.mfaEnabledAt?.toISOString() ?? null,
      recoveryCodesLeft: user.mfaRecoveryHashes.length,
    };
  }

  async isEnabled(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { mfaEnabledAt: true, mfaSecretEnc: true },
    });
    return Boolean(user?.mfaEnabledAt && user.mfaSecretEnc);
  }

  async startSetup(userId: string): Promise<MfaSetup> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, mfaEnabledAt: true },
    });
    if (!user) throw NotFound('Пользователь не найден.');
    if (user.mfaEnabledAt) {
      throw Conflict('MFA уже включена. Сначала отключите её.', { code: 'mfa_already_enabled' });
    }

    // Повторная настройка до подтверждения перегенерирует секрет: старый мог не
    // попасть в аутентификатор, и «застрять» с ним пользователь не должен.
    const secret = generateTotpSecret();
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        mfaSecretEnc: encryptSecret(secret, this.env.MFA_SECRET_KEY),
        mfaEnabledAt: null,
        mfaLastStep: null,
        mfaRecoveryHashes: [],
      },
    });

    return { secret, otpauthUrl: otpauthUrl({ issuer: ISSUER, account: user.email, secret }) };
  }

  async enable(userId: string, code: string): Promise<{ recoveryCodes: string[] }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { mfaSecretEnc: true, mfaEnabledAt: true },
    });
    if (!user?.mfaSecretEnc) {
      throw BadRequest('Сначала начните настройку MFA.', { code: 'mfa_setup_not_started' });
    }
    if (user.mfaEnabledAt) {
      throw Conflict('MFA уже включена.', { code: 'mfa_already_enabled' });
    }

    const secret = decryptSecret(user.mfaSecretEnc, this.env.MFA_SECRET_KEY);
    const verification = verifyTotp(secret, code, { digits: TOTP_DIGITS });
    if (!verification.valid) {
      throw BadRequest('Неверный код из аутентификатора.', { code: 'mfa_invalid' });
    }

    const recoveryCodes = generateRecoveryCodes(RECOVERY_CODES_COUNT);
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        mfaEnabledAt: new Date(),
        mfaLastStep: verification.step,
        mfaRecoveryHashes: recoveryCodes.map(hashRecoveryCode),
      },
    });
    this.logger.log(`mfa enabled: user=${userId}`);

    return { recoveryCodes };
  }

  async disable(userId: string, password: string, code: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true, mfaEnabledAt: true, mfaSecretEnc: true },
    });
    if (!user?.mfaEnabledAt || !user.mfaSecretEnc) {
      throw Conflict('MFA не включена.', { code: 'mfa_not_enabled' });
    }

    const passwordOk = await this.password.verify(user.passwordHash, password);
    if (!passwordOk) {
      throw Unauthorized('Неверный пароль.', { code: 'invalid_credentials' });
    }
    const codeOk = await this.verify(userId, code);
    if (!codeOk) {
      throw BadRequest('Неверный код MFA.', { code: 'mfa_invalid' });
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaSecretEnc: null, mfaEnabledAt: null, mfaLastStep: null, mfaRecoveryHashes: [] },
    });
    this.logger.warn(`mfa disabled: user=${userId}`);
  }

  /**
   * Проверка второго фактора: TOTP-код (с защитой от повтора) или резервный код
   * (одноразовый). Возвращает false, если MFA не включена.
   */
  async verify(userId: string, code: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        mfaEnabledAt: true,
        mfaSecretEnc: true,
        mfaLastStep: true,
      },
    });
    if (!user?.mfaEnabledAt || !user.mfaSecretEnc) return false;

    const trimmed = code.trim();
    if (/^\d{6}$/.test(trimmed)) {
      const secret = decryptSecret(user.mfaSecretEnc, this.env.MFA_SECRET_KEY);
      const verification = verifyTotp(secret, trimmed, { digits: TOTP_DIGITS });
      if (!verification.valid) return false;
      return this.claimStep(userId, verification.step, user.mfaLastStep);
    }

    return this.consumeRecoveryCode(userId, trimmed);
  }

  private async claimStep(userId: string, step: number, lastStep: number | null): Promise<boolean> {
    if (lastStep !== null && step <= lastStep) {
      // Код уже использован (в том числе в соседнем окне) — второй раз не пускаем.
      return false;
    }
    const updated = await this.prisma.user.updateMany({
      where: {
        id: userId,
        OR: [{ mfaLastStep: null }, { mfaLastStep: { lt: step } }],
      },
      data: { mfaLastStep: step },
    });
    return updated.count === 1;
  }

  private async consumeRecoveryCode(userId: string, code: string): Promise<boolean> {
    const hash = hashRecoveryCode(code);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { mfaRecoveryHashes: true },
    });
    if (!user || !user.mfaRecoveryHashes.includes(hash)) return false;

    const updated = await this.prisma.user.updateMany({
      where: { id: userId, mfaRecoveryHashes: { has: hash } },
      data: { mfaRecoveryHashes: { set: user.mfaRecoveryHashes.filter((item) => item !== hash) } },
    });
    if (updated.count === 1) {
      this.logger.warn(`mfa recovery code used: user=${userId}`);
    }
    return updated.count === 1;
  }
}
