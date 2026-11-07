import { describe, expect, it, vi } from 'vitest';

import { MfaService } from '../mfa.service.js';
import { decryptSecret } from '../secret-box.js';
import { totpCode } from '../totp.js';

const ENV_KEY = 'test-mfa-secret-key-32-characters-ok';

interface FakeUser {
  id: string;
  email: string;
  passwordHash: string;
  mfaEnabledAt: Date | null;
  mfaSecretEnc: string | null;
  mfaRecoveryHashes: string[];
  mfaLastStep: number | null;
}

interface UpdateArgs {
  where: { id: string; OR?: unknown; mfaRecoveryHashes?: { has: string } };
  data: Record<string, unknown>;
}

interface UpdateManyArgs {
  where: { id: string; OR?: unknown; mfaRecoveryHashes?: { has: string } };
  data: { mfaLastStep?: number; mfaRecoveryHashes?: { set: string[] } };
}

function build(overrides: Partial<FakeUser> = {}) {
  const user: FakeUser = {
    id: 'u1',
    email: 'sa@avto05.ru',
    passwordHash: 'hash',
    mfaEnabledAt: null,
    mfaSecretEnc: null,
    mfaRecoveryHashes: [],
    mfaLastStep: null,
    ...overrides,
  };

  const update = vi.fn(async ({ data }: UpdateArgs) => {
    Object.assign(user, data);
    return user;
  });

  const updateMany = vi.fn(async ({ where, data }: UpdateManyArgs) => {
    if (where.mfaRecoveryHashes?.has) {
      if (!user.mfaRecoveryHashes.includes(where.mfaRecoveryHashes.has)) return { count: 0 };
      user.mfaRecoveryHashes = data.mfaRecoveryHashes?.set ?? [];
      return { count: 1 };
    }
    if (where.OR) {
      const step = data.mfaLastStep ?? 0;
      if (user.mfaLastStep !== null && !(user.mfaLastStep < step)) return { count: 0 };
      user.mfaLastStep = step;
      return { count: 1 };
    }
    return { count: 0 };
  });

  const prisma = {
    user: {
      findUnique: vi.fn(async () => user),
      update,
      updateMany,
    },
  };

  const password = { verify: vi.fn().mockResolvedValue(true) };
  const env = { MFA_SECRET_KEY: ENV_KEY };

  const service = new MfaService(env as never, prisma as never, password as never);
  return { service, user, update, updateMany, password, prisma };
}

describe('MfaService', () => {
  it('status: выключена по умолчанию', async () => {
    const { service } = build();

    await expect(service.status('u1')).resolves.toEqual({
      enabled: false,
      enabledAt: null,
      recoveryCodesLeft: 0,
    });
  });

  it('startSetup шифрует секрет и отдаёт otpauth-ссылку', async () => {
    const { service, user } = build();

    const setup = await service.startSetup('u1');

    expect(setup.secret).toMatch(/^[A-Z2-7]+$/);
    expect(setup.otpauthUrl).toContain('otpauth://totp/');
    expect(user.mfaSecretEnc).toBeTruthy();
    expect(user.mfaSecretEnc).not.toContain(setup.secret);
    expect(decryptSecret(user.mfaSecretEnc!, ENV_KEY)).toBe(setup.secret);
  });

  it('startSetup при уже включённой MFA → 409', async () => {
    const { service } = build({ mfaEnabledAt: new Date(), mfaSecretEnc: 'v1.a.b.c' });

    await expect(service.startSetup('u1')).rejects.toMatchObject({
      response: { status: 409, code: 'mfa_already_enabled' },
    });
  });

  it('enable: неверный код → 400, секрет остаётся неактивным', async () => {
    const { service, user } = build();
    await service.startSetup('u1');
    user.mfaLastStep = null;

    await expect(service.enable('u1', '000000')).rejects.toMatchObject({
      response: { status: 400, code: 'mfa_invalid' },
    });
    expect(user.mfaEnabledAt).toBeNull();
  });

  it('enable: верный код включает MFA и выдаёт 10 резервных кодов (в БД — хеши)', async () => {
    const { service, user } = build();
    const setup = await service.startSetup('u1');

    const result = await service.enable('u1', totpCode(setup.secret));

    expect(result.recoveryCodes).toHaveLength(10);
    expect(user.mfaEnabledAt).toBeInstanceOf(Date);
    expect(user.mfaRecoveryHashes).toHaveLength(10);
    expect(user.mfaRecoveryHashes).not.toContain(result.recoveryCodes[0]);
  });

  it('verify: TOTP-код принимается один раз (защита от повтора)', async () => {
    const { service, user } = build();
    const setup = await service.startSetup('u1');
    await service.enable('u1', totpCode(setup.secret));

    // Код, которым включили MFA, уже «сожжён» — повторно не проходит.
    await expect(service.verify('u1', totpCode(setup.secret))).resolves.toBe(false);

    user.mfaLastStep = null;
    await expect(service.verify('u1', totpCode(setup.secret))).resolves.toBe(true);
    expect(user.mfaLastStep).toBeGreaterThan(0);
  });

  it('verify: резервный код одноразовый', async () => {
    const { service, user } = build();
    const setup = await service.startSetup('u1');
    const { recoveryCodes } = await service.enable('u1', totpCode(setup.secret));
    user.mfaLastStep = null;

    await expect(service.verify('u1', recoveryCodes[0]!)).resolves.toBe(true);
    expect(user.mfaRecoveryHashes).toHaveLength(9);
    await expect(service.verify('u1', recoveryCodes[0]!)).resolves.toBe(false);
  });

  it('verify без включённой MFA → false', async () => {
    const { service } = build();

    await expect(service.verify('u1', '123456')).resolves.toBe(false);
  });

  it('disable: требует пароль и код, затем очищает секрет', async () => {
    const { service, user, password } = build();
    const setup = await service.startSetup('u1');
    await service.enable('u1', totpCode(setup.secret));
    user.mfaLastStep = null;

    password.verify.mockResolvedValueOnce(false);
    await expect(service.disable('u1', 'wrong-pass', totpCode(setup.secret))).rejects.toMatchObject({
      response: { status: 401, code: 'invalid_credentials' },
    });

    user.mfaLastStep = null;
    await service.disable('u1', 'password123', totpCode(setup.secret));
    expect(user.mfaEnabledAt).toBeNull();
    expect(user.mfaSecretEnc).toBeNull();
    expect(user.mfaRecoveryHashes).toEqual([]);
  });
});
