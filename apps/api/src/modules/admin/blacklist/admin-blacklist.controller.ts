// [track-K] Admin Blacklist controller — CRUD для BlacklistEntry.
// Под /v1/admin/blacklist; роль MODERATOR/ADMIN/SUPERADMIN.

import {
  CreateBlacklistEntryRequest,
  ListBlacklistQuery,
  type BlacklistListResponse,
} from '@avto05/validators';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

import { Roles } from '../../../common/auth/roles.decorator.js';
import { RolesGuard } from '../../../common/auth/roles.guard.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../common/decorators/current-user.decorator.js';
import { zodPipe } from '../../../common/pipes/zod-validation.pipe.js';

import { AdminBlacklistService } from './admin-blacklist.service.js';

const CreatePipe = zodPipe(CreateBlacklistEntryRequest);
const ListPipe = zodPipe(ListBlacklistQuery);

@Controller({ path: 'admin/blacklist', version: '1' })
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('MODERATOR', 'ADMIN', 'SUPERADMIN')
export class AdminBlacklistController {
  constructor(private readonly svc: AdminBlacklistService) {}

  @Get()
  async list(
    @Query(ListPipe)
    q: {
      type?: 'PHONE' | 'EMAIL' | 'IP';
      search?: string;
      cursor?: string;
      limit: number;
    },
  ): Promise<BlacklistListResponse> {
    return this.svc.list(q);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(CreatePipe)
    body: {
      type: 'PHONE' | 'EMAIL' | 'IP';
      value: string;
      reason: string;
      expiresAt?: string;
    },
  ): Promise<{ id: string }> {
    return this.svc.create(actor.id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string): Promise<void> {
    await this.svc.remove(id);
  }
}
