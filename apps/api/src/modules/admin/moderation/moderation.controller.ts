import {
  ModerationDecisionRequest,
  ModerationQueueQuery,
  ModerationRejectRequest,
} from '@avto05/validators';
import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

import { Roles } from '../../../common/auth/roles.decorator.js';
import { RolesGuard } from '../../../common/auth/roles.guard.js';
import { CurrentUser, type AuthenticatedUser } from '../../../common/decorators/current-user.decorator.js';
import { zodPipe } from '../../../common/pipes/zod-validation.pipe.js';

import { ModerationService } from './moderation.service.js';

@Controller({ path: 'admin/moderation', version: '1' })
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN', 'MODERATOR')
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Get('queue')
  async getQueue(@Query(zodPipe(ModerationQueueQuery)) query: typeof ModerationQueueQuery._type) {
    return this.moderation.getQueue(query);
  }

  @Get('stats')
  async getStats() {
    return this.moderation.getStats();
  }

  @Get(':listingId')
  async getDetails(@Param('listingId') listingId: string) {
    return this.moderation.getDetails(listingId);
  }

  @Post(':listingId/approve')
  async approve(
    @Param('listingId') listingId: string,
    @Body(zodPipe(ModerationDecisionRequest)) action: typeof ModerationDecisionRequest._type,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.moderation.approve(listingId, action, user.id);
  }

  @Post(':listingId/reject')
  async reject(
    @Param('listingId') listingId: string,
    @Body(zodPipe(ModerationRejectRequest)) action: typeof ModerationRejectRequest._type,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.moderation.reject(listingId, action, user.id);
  }
}
