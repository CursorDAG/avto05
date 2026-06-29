// [phase-2.5 #1] Admin config controller: GET /admin/config (list), PATCH /admin/config (bulk).
// Защищён @Roles(MODERATOR/ADMIN/SUPERADMIN) — read; write только ADMIN/SUPERADMIN.
// Audit log в AdminAction (action='admin_config.update') с полным payload изменений.

import { UpdateAdminConfigRequest } from '@avto05/validators';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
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
import { PrismaService } from '../../prisma/prisma.service.js';

import { AdminConfigService, type AdminConfigEntryDto } from './admin-config.service.js';

const UpdatePipe = zodPipe(UpdateAdminConfigRequest);

interface UpdateBody {
  entries: { key: string; value: unknown }[];
}

@Controller({ path: 'admin/config', version: '1' })
@UseGuards(AuthGuard('jwt'), RolesGuard)
export class AdminConfigController {
  constructor(
    private readonly svc: AdminConfigService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @Roles('MODERATOR', 'ADMIN', 'SUPERADMIN')
  async list(): Promise<{ items: AdminConfigEntryDto[] }> {
    return { items: await this.svc.getAll() };
  }

  @Patch()
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN', 'SUPERADMIN')
  async update(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(UpdatePipe) body: UpdateBody,
    @Req() req: FastifyRequest,
  ): Promise<{ items: AdminConfigEntryDto[] }> {
    const ip = (req.ip || '0.0.0.0').toString();
    const userAgent = (req.headers['user-agent'] as string | undefined) ?? 'unknown';

    for (const entry of body.entries) {
      await this.svc.set(entry.key, entry.value, actor.id);
      await this.prisma.adminAction.create({
        data: {
          actorId: actor.id,
          action: 'admin_config.update',
          targetType: 'AdminConfig',
          targetId: entry.key,
          payload: { value: entry.value as never },
          ip,
          userAgent,
        },
      });
    }

    return { items: await this.svc.getAll() };
  }
}
