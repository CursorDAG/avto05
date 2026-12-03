import type { VerifiedPhoneDto as VerifiedPhoneDtoSchema } from '@avto05/validators';
import { Controller, Delete, Get, HttpCode, HttpStatus, Param, UseGuards } from '@nestjs/common';
import type { z } from 'zod';

import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator.js';

import { VerificationService } from './verification.service.js';

// [contract-change 2026-12-03] Эндпоинты были описаны в docs/API.md, но не
// реализованы. Понадобились, чтобы форма объявления могла подставить уже
// подтверждённый номер в необязательное поле телефона, а профиль — показать
// и удалить номера.
@Controller('me')
@UseGuards(JwtAuthGuard)
export class MyPhonesController {
  constructor(private readonly service: VerificationService) {}

  @Get('verified-phones')
  async list(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ items: Array<z.infer<typeof VerifiedPhoneDtoSchema>> }> {
    return { items: await this.service.listVerifiedPhones(user.id) };
  }

  @Delete('verified-phones/:id')
  @HttpCode(HttpStatus.OK)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<{ ok: true }> {
    await this.service.removeVerifiedPhone(user.id, id);
    return { ok: true };
  }
}
