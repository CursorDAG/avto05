import { ForbiddenException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';

import { ROLES_KEY } from '../roles.decorator.js';
import { RolesGuard } from '../roles.guard.js';

function makeContext(role: string | undefined): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user: role ? { role } : undefined }),
    }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
}

function makeReflector(required: string[] | undefined): Reflector {
  return {
    getAllAndOverride: () => required,
  } as unknown as Reflector;
}

describe('RolesGuard', () => {
  it('allows when no @Roles metadata is present', () => {
    const guard = new RolesGuard(makeReflector(undefined));
    expect(guard.canActivate(makeContext('USER'))).toBe(true);
  });

  it('allows when @Roles is empty array', () => {
    const guard = new RolesGuard(makeReflector([]));
    expect(guard.canActivate(makeContext('USER'))).toBe(true);
  });

  it('allows MODERATOR for admin endpoint', () => {
    const guard = new RolesGuard(makeReflector(['MODERATOR', 'ADMIN', 'SUPERADMIN']));
    expect(guard.canActivate(makeContext('MODERATOR'))).toBe(true);
  });

  it('rejects USER for admin endpoint', () => {
    const guard = new RolesGuard(makeReflector(['MODERATOR', 'ADMIN', 'SUPERADMIN']));
    expect(() => guard.canActivate(makeContext('USER'))).toThrow(ForbiddenException);
  });

  it('rejects unauthenticated request', () => {
    const guard = new RolesGuard(makeReflector(['ADMIN']));
    expect(() => guard.canActivate(makeContext(undefined))).toThrow(ForbiddenException);
  });

  it('exposes ROLES_KEY constant', () => {
    expect(ROLES_KEY).toBe('avto05:roles');
  });
});
