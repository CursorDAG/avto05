import {
  RecentlyViewedAddRequest,
  RecentlyViewedListQuery,
  RecentlyViewedSyncRequest,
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
} from '@nestjs/common';

import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator.js';
import { zodPipe } from '../../common/pipes/zod-validation.pipe.js';

import {
  RecentlyViewedService,
  type RecentlyViewedListResult,
} from './recently-viewed.service.js';

const AddPipe = zodPipe(RecentlyViewedAddRequest);
const SyncPipe = zodPipe(RecentlyViewedSyncRequest);
const ListQueryPipe = zodPipe(RecentlyViewedListQuery);

@Controller('me/recently-viewed')
export class RecentlyViewedController {
  constructor(private readonly service: RecentlyViewedService) {}

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  async add(
    @CurrentUser() user: AuthenticatedUser,
    @Body(AddPipe) body: { listingId: string },
  ): Promise<void> {
    await this.service.add(user.id, body.listingId);
  }

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(ListQueryPipe) query: { limit: number },
  ): Promise<RecentlyViewedListResult> {
    return this.service.list(user.id, query.limit);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async clear(@CurrentUser() user: AuthenticatedUser): Promise<void> {
    await this.service.clear(user.id);
  }

  @Delete(':listingId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('listingId') listingId: string,
  ): Promise<void> {
    await this.service.removeOne(user.id, listingId);
  }

  @Post('sync')
  @HttpCode(HttpStatus.OK)
  async sync(
    @CurrentUser() user: AuthenticatedUser,
    @Body(SyncPipe) body: { items: Array<{ listingId: string; viewedAt: number }> },
  ): Promise<{ merged: number; kept: number }> {
    return this.service.sync(user.id, body.items);
  }
}
