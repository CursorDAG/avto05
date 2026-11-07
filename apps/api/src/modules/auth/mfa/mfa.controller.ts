import { MfaDisableRequest, MfaEnableRequest } from '@avto05/validators';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { z } from 'zod';

import { JwtAuthGuard } from '../../../common/auth/jwt-auth.guard.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../common/decorators/current-user.decorator.js';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { AuthRateLimiterService } from '../auth-rate-limiter.service.js';

import { MfaService } from './mfa.service.js';

// Настройка второго фактора. Эндпоинты под общим JWT-гардом: включить/выключить
// MFA может только сам пользователь. Коды проверки ограничены rate-limit'ом
// (scope 'mfa'), чтобы перебор 6 цифр был невыгоден.
@Controller({ path: 'me/mfa', version: '1' })
@UseGuards(JwtAuthGuard)
export class MfaController {
  constructor(
    private readonly mfa: MfaService,
    private readonly rateLimiter: AuthRateLimiterService,
  ) {}

  @Get()
  async status(@CurrentUser() user: AuthenticatedUser) {
    return this.mfa.status(user.id);
  }

  @Post('setup')
  @HttpCode(HttpStatus.OK)
  async setup(@CurrentUser() user: AuthenticatedUser, @Req() req: FastifyRequest) {
    await this.limit(user, req);
    return this.mfa.startSetup(user.id);
  }

  @Post('enable')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe({ schema: MfaEnableRequest }))
  async enable(
    @Body() body: z.infer<typeof MfaEnableRequest>,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: FastifyRequest,
  ) {
    await this.limit(user, req);
    return this.mfa.enable(user.id, body.code);
  }

  @Post('disable')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe({ schema: MfaDisableRequest }))
  async disable(
    @Body() body: z.infer<typeof MfaDisableRequest>,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: FastifyRequest,
  ) {
    await this.limit(user, req);
    await this.mfa.disable(user.id, body.password, body.code);
    return { ok: true };
  }

  private async limit(user: AuthenticatedUser, req: FastifyRequest): Promise<void> {
    const ip = (req.ip || '0.0.0.0').toString();
    await this.rateLimiter.assert('mfa', ip, user.id);
  }
}
