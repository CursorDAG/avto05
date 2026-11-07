import {
  CreateOrderRequest,
  OrderListQuery,
} from '@avto05/validators';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';

import { Public } from '../../common/auth/public.decorator.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator.js';
import { zodPipe } from '../../common/pipes/zod-validation.pipe.js';
import { RateLimit } from '../../common/throttle/rate-limit.js';

import { mapOrder, mapTariff } from './billing.mapper.js';
import { OrdersService } from './orders.service.js';
import { PromotionCreditsService } from './promotion-credits.service.js';
import { TariffsService } from './tariffs.service.js';

const CreateOrderPipe = zodPipe(CreateOrderRequest);
const OrderListQueryPipe = zodPipe(OrderListQuery);

@Controller({ path: 'billing', version: '1' })
export class BillingController {
  constructor(
    private readonly tariffs: TariffsService,
    private readonly orders: OrdersService,
    private readonly credits: PromotionCreditsService,
  ) {}

  @Public()
  @Get('tariffs')
  async listTariffs() {
    const items = await this.tariffs.listPublic();
    return { items: items.map(mapTariff) };
  }

  @Post('orders')
  @HttpCode(HttpStatus.CREATED)
  @RateLimit('billing')
  async createOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Body(CreateOrderPipe) body: { tariffCode: string; listingId?: string },
  ) {
    return this.orders.createOrder({
      userId: user.id,
      tariffCode: body.tariffCode,
      listingId: body.listingId,
    });
  }

  @Get('credits')
  async myCredits(@CurrentUser() user: AuthenticatedUser) {
    return {
      balances: await this.credits.balances(user.id),
      items: await this.credits.history(user.id),
    };
  }

  @Get('orders/:id')
  async getOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const order = await this.orders.getForUser(user.id, id);
    return mapOrder(order);
  }
}

@Controller({ path: 'me', version: '1' })
export class MyOrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get('orders')
  async myOrders(
    @CurrentUser() user: AuthenticatedUser,
    @Query(OrderListQueryPipe) query: { cursor?: string; limit: number },
  ) {
    const page = await this.orders.listForUser(user.id, query.cursor, query.limit);
    return {
      items: page.items.map((o) => mapOrder(o)),
      page: { nextCursor: page.nextCursor, limit: query.limit },
    };
  }
}
