import { dealerListQuerySchema, dealerProfileUpdateSchema } from '@avto05/validators';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Patch,
  Query,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import type { z } from 'zod';

import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { Public } from '../../common/auth/public.decorator.js';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { ZodValidationException } from '../../common/exceptions/zod-validation.exception.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { ENV } from '../../config/config.module.js';
import type { AppEnv } from '../../config/env.js';

import { DealersService } from './dealers.service.js';

@Controller('me')
@UseGuards(JwtAuthGuard)
export class MeDealerController {
  constructor(private readonly dealers: DealersService) {}

  @Get('dealer-profile')
  async getMine(@CurrentUser() user: AuthenticatedUser) {
    return this.dealers.getMyProfile(user.id);
  }

  @Patch('dealer-profile')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe({ schema: dealerProfileUpdateSchema }))
  async patchMine(
    @Body() body: z.infer<typeof dealerProfileUpdateSchema>,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ type: string }> {
    return this.dealers.updateMyProfileType(user.id, body.type);
  }
}

@Controller('dealers')
export class DealersController {
  constructor(
    @Inject(ENV) private readonly env: AppEnv,
    private readonly dealers: DealersService,
  ) {}

  @Public()
  @Get()
  async list(@Query() rawQuery: unknown) {
    const parsed = dealerListQuerySchema.safeParse(rawQuery ?? {});
    if (!parsed.success) throw new ZodValidationException(parsed.error);
    const result = await this.dealers.list(this.env, parsed.data);
    return {
      items: result.items,
      page: { nextCursor: result.nextCursor, limit: result.limit },
    };
  }
}
