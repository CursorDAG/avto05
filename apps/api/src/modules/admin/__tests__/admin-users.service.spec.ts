import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { AdminUsersService } from '../users/admin-users.service.js';

interface BuildOptions {
  targetRole?: string;
  targetStatus?: string;
  roleCount?: number;
  mfaEnabled?: boolean;
  mfaValid?: boolean;
}

function build(opts: BuildOptions = {}) {
  const listRow = {
    id: 'u1',
    email: 'u@example.com',
    name: 'User',
    role: 'USER',
    status: 'ACTIVE',
    createdAt: new Date('2026-10-01T00:00:00Z'),
    lastSeenAt: null,
    _count: { listings: 3, reviewsReceived: 1 },
  };
  const findMany = vi.fn().mockResolvedValue([listRow]);
  const groupBy = vi.fn().mockResolvedValue([{ status: 'ACTIVE', _count: { _all: 1 } }]);
  const findFirst = vi.fn().mockResolvedValue({
    id: 'u1',
    status: opts.targetStatus ?? 'ACTIVE',
    role: opts.targetRole ?? 'USER',
  });
  const count = vi.fn().mockResolvedValue(opts.roleCount ?? 2);
  const update = vi.fn().mockResolvedValue({});
  const deleteMany = vi.fn().mockResolvedValue({ count: 1 });
  const actionCreate = vi.fn().mockResolvedValue({});
  const transaction = vi.fn(async (ops: unknown[]) => Promise.all(ops as Promise<unknown>[]));

  const prisma = {
    user: { findMany, groupBy, findFirst, update, count },
    refreshToken: { deleteMany },
    adminAction: { create: actionCreate },
    $transaction: transaction,
  } as unknown as ConstructorParameters<typeof AdminUsersService>[0];

  const mfa = {
    isEnabled: vi.fn().mockResolvedValue(opts.mfaEnabled ?? true),
    verify: vi.fn().mockResolvedValue(opts.mfaValid ?? true),
  } as unknown as ConstructorParameters<typeof AdminUsersService>[1];
  const rateLimiter = { assert: vi.fn().mockResolvedValue(undefined) };

  return {
    service: new AdminUsersService(prisma, mfa, rateLimiter as never),
    findMany,
    findFirst,
    count,
    deleteMany,
    actionCreate,
    mfa,
    rateLimiter,
  };
}

const meta = { ip: '127.0.0.1', userAgent: 'test' };
const CODE = '123456';

describe('AdminUsersService', () => {
  it('список: отдаёт счётчики и маппит поля', async () => {
    const { service } = build();

    const res = await service.list({ limit: 25 });

    expect(res.items[0]).toMatchObject({ id: 'u1', listingsCount: 3, reviewsCount: 1 });
    expect(res.counts).toEqual({ ACTIVE: 1 });
  });

  it('бан: отзывает refresh-токены и пишет audit-log', async () => {
    const { service, deleteMany, actionCreate } = build();

    await service.ban('moderator-1', 'u1', { reason: 'спам' }, meta);

    expect(deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1' } });
    expect(actionCreate.mock.calls[0]![0].data).toMatchObject({
      action: 'user.ban',
      targetId: 'u1',
      actorId: 'moderator-1',
    });
  });

  it('бан несуществующего → 404', async () => {
    const { service, findFirst } = build();
    findFirst.mockResolvedValue(null);

    await expect(service.ban('a', 'nope', { reason: 'x' }, meta)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('смена роли: проверяет MFA, обновляет роль, отзывает токены и пишет audit-log', async () => {
    const { service, deleteMany, actionCreate, mfa, rateLimiter } = build({ roleCount: 2 });

    const res = await service.changeRole('sa-1', 'u1', 'MODERATOR', meta, CODE);

    expect(mfa.verify).toHaveBeenCalledWith('sa-1', CODE);
    expect(rateLimiter.assert).toHaveBeenCalledWith('mfa', meta.ip, 'sa-1');
    expect(res).toEqual({ ok: true, role: 'MODERATOR' });
    expect(deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1' } });
    expect(actionCreate.mock.calls[0]![0].data).toMatchObject({
      action: 'user.role',
      targetId: 'u1',
      actorId: 'sa-1',
      payload: { from: 'USER', to: 'MODERATOR' },
    });
  });

  it('смена роли без настроенной MFA → 403 mfa_setup_required', async () => {
    const { service, deleteMany } = build({ mfaEnabled: false });

    await expect(service.changeRole('sa-1', 'u1', 'ADMIN', meta, CODE)).rejects.toMatchObject({
      response: { status: 403, code: 'mfa_setup_required' },
    });
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it('смена роли без кода → 403 mfa_required', async () => {
    const { service } = build();

    await expect(service.changeRole('sa-1', 'u1', 'ADMIN', meta)).rejects.toMatchObject({
      response: { status: 403, code: 'mfa_required' },
    });
  });

  it('смена роли с неверным кодом → 403 mfa_invalid', async () => {
    const { service } = build({ mfaValid: false });

    await expect(service.changeRole('sa-1', 'u1', 'ADMIN', meta, '000000')).rejects.toMatchObject({
      response: { status: 403, code: 'mfa_invalid' },
    });
  });

  it('нельзя менять роль самому себе', async () => {
    const { service } = build();

    await expect(service.changeRole('u1', 'u1', 'ADMIN', meta, CODE)).rejects.toMatchObject({
      response: { code: 'self_role_change' },
    });
  });

  it('нельзя снять последнего SUPERADMIN', async () => {
    const { service } = build({ targetRole: 'SUPERADMIN', roleCount: 1 });

    await expect(service.changeRole('sa-1', 'u1', 'ADMIN', meta, CODE)).rejects.toMatchObject({
      response: { code: 'last_superadmin' },
    });
  });

  it('нельзя снять последнего ADMIN', async () => {
    const { service } = build({ targetRole: 'ADMIN', roleCount: 1 });

    await expect(service.changeRole('sa-1', 'u1', 'USER', meta, CODE)).rejects.toMatchObject({
      response: { code: 'last_admin' },
    });
  });
});
