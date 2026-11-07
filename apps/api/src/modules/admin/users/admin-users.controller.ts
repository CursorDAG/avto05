import {
  AdminUpdateUserRoleRequest,
  AdminUserListQuery,
  BanUserRequest,
} from '@avto05/validators';
import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { FastifyRequest } from 'fastify';

import { Roles } from '../../../common/auth/roles.decorator.js';
import { RolesGuard } from '../../../common/auth/roles.guard.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../common/decorators/current-user.decorator.js';
import { zodPipe } from '../../../common/pipes/zod-validation.pipe.js';

import { AdminUsersService } from './admin-users.service.js';

const ListPipe = zodPipe(AdminUserListQuery);
const BanPipe = zodPipe(BanUserRequest);
const RolePipe = zodPipe(AdminUpdateUserRoleRequest);

@Controller({ path: 'admin/users', version: '1' })
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('MODERATOR', 'ADMIN', 'SUPERADMIN')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  async list(@Query(ListPipe) query: typeof AdminUserListQuery._type) {
    return this.users.list(query);
  }

  @Post(':id/ban')
  async ban(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body(BanPipe) body: typeof BanUserRequest._type,
    @Req() req: FastifyRequest,
  ) {
    return this.users.ban(actor.id, id, body, {
      ip: (req.ip || '0.0.0.0').toString(),
      userAgent: (req.headers['user-agent'] as string | undefined) ?? 'unknown',
    });
  }

  @Patch(':id/role')
  // Контракт требует «SUPERADMIN + MFA»; MFA пока нет, поэтому действует
  // консервативная половина правила — только SUPERADMIN (docs/API.md).
  @Roles('SUPERADMIN')
  async changeRole(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body(RolePipe) body: typeof AdminUpdateUserRoleRequest._type,
    @Headers('x-mfa-code') mfaCode: string | undefined,
    @Req() req: FastifyRequest,
  ) {
    return this.users.changeRole(
      actor.id,
      id,
      body.role,
      {
        ip: (req.ip || '0.0.0.0').toString(),
        userAgent: (req.headers['user-agent'] as string | undefined) ?? 'unknown',
      },
      mfaCode,
    );
  }

  @Post(':id/unban')
  async unban(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
  ) {
    return this.users.unban(actor.id, id, {
      ip: (req.ip || '0.0.0.0').toString(),
      userAgent: (req.headers['user-agent'] as string | undefined) ?? 'unknown',
    });
  }
}
