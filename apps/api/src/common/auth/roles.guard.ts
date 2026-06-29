import type { UserRole } from '@avto05/types';
import { ForbiddenException, Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { ROLES_KEY } from './roles.decorator.js';

interface RequestWithUser {
  user?: { role?: UserRole };
}

// Временный RolesGuard для B4-стабов admin-CRUD каталога/гео.
// Трек E может заменить на свою production-реализацию (с audit-log,
// scope-проверками и т.п.) — в этом случае удалить из catalog/geo контроллеров
// импорт и использовать новый.
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const req = context.switchToHttp().getRequest<RequestWithUser>();
    const role = req.user?.role;
    if (!role || !required.includes(role)) {
      throw new ForbiddenException({
        type: 'urn:avto05:forbidden',
        title: 'Forbidden',
        status: 403,
        detail: 'Недостаточно прав для выполнения операции.',
      });
    }
    return true;
  }
}
