import {
  BadRequestException,
  Body,
  Controller,
  Get,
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
import {
  PromotionCreditsService,
  type CreditType,
} from '../../billing/promotion-credits.service.js';

function assertType(value: unknown): CreditType {
  if (value !== 'TOP' && value !== 'URGENT') {
    throw new BadRequestException('type должен быть TOP или URGENT');
  }
  return value;
}

function assertQuantity(value: unknown, max = 1000): number {
  const quantity = Number(value);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > max) {
    throw new BadRequestException(`quantity должен быть от 1 до ${max}`);
  }
  return quantity;
}

@Controller({ path: 'admin/promotion-credits', version: '1' })
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN', 'SUPERADMIN')
export class AdminPromotionCreditsController {
  constructor(private readonly credits: PromotionCreditsService) {}

  @Get()
  async getForUser(@Query('userId') userId: string | undefined) {
    if (!userId) throw new BadRequestException('userId обязателен');
    return {
      userId,
      balances: await this.credits.balances(userId),
      items: await this.credits.history(userId),
    };
  }

  @Post('grant')
  async grant(
    @CurrentUser() admin: AuthenticatedUser,
    @Body()
    body: { userId?: string; type?: string; quantity?: number; note?: string },
  ) {
    if (!body?.userId) throw new BadRequestException('userId обязателен');
    const type = assertType(body.type);
    const quantity = assertQuantity(body.quantity);
    await this.credits.grant({
      userId: body.userId,
      type,
      quantity,
      note: body.note,
      createdById: admin.id,
    });
    return {
      balances: await this.credits.balances(body.userId),
      items: await this.credits.history(body.userId),
    };
  }

  @Post('revoke')
  async revoke(
    @Body() body: { userId?: string; type?: string; quantity?: number },
  ) {
    if (!body?.userId) throw new BadRequestException('userId обязателен');
    const type = assertType(body.type);
    const quantity = assertQuantity(body.quantity);
    return { balances: await this.credits.revoke({ userId: body.userId, type, quantity }) };
  }

  @Post('revoke-all')
  async revokeAll(@Body() body: { type?: string }) {
    const type = assertType(body.type);
    return this.credits.revokeAll(type);
  }

  @Post('grant-all')
  async grantAll(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() body: { type?: string; quantity?: number; note?: string },
  ) {
    const type = assertType(body.type);
    const quantity = assertQuantity(body.quantity, 100);
    const result = await this.credits.grantAll({
      type,
      quantity,
      note: body.note,
      createdById: admin.id,
    });
    return result;
  }
}
