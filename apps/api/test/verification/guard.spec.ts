import { describe, expect, it, vi } from 'vitest';

import { RequireVerifiedPhoneGuard } from '../../src/common/auth/require-verified-phone.guard.js';

function makeContext(userId: string | undefined): never {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user: userId ? { id: userId } : undefined }),
    }),
  } as never;
}

function makeGuard(hasPhone: boolean): RequireVerifiedPhoneGuard {
  const verification = { hasVerifiedPhone: vi.fn(async () => hasPhone) } as never;
  return new RequireVerifiedPhoneGuard(verification);
}

describe('RequireVerifiedPhoneGuard', () => {
  it('пропускает пользователя с verified phone', async () => {
    const guard = makeGuard(true);
    await expect(guard.canActivate(makeContext('u1'))).resolves.toBe(true);
  });

  it('отбивает 403 при отсутствии verified phone', async () => {
    const guard = makeGuard(false);
    await expect(guard.canActivate(makeContext('u1'))).rejects.toMatchObject({
      response: { status: 403, code: 'phone_not_verified' },
    });
  });

  it('отбивает 403 unauthorized без request.user', async () => {
    const guard = makeGuard(true);
    await expect(guard.canActivate(makeContext(undefined))).rejects.toMatchObject({
      response: { code: 'unauthorized' },
    });
  });
});
