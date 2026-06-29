import type { UserRole } from '@avto05/types';
import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'avto05:roles';

export const Roles = (...roles: UserRole[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);
