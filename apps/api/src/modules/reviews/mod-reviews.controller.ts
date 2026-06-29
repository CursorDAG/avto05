import { ModReviewListQuery, RejectReviewRequest } from '@avto05/validators';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

import { Roles } from '../../common/auth/roles.decorator.js';
import { RolesGuard } from '../../common/auth/roles.guard.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator.js';
import { zodPipe } from '../../common/pipes/zod-validation.pipe.js';

import { ModReviewsService } from './mod-reviews.service.js';

const ListPipe = zodPipe(ModReviewListQuery);
const RejectPipe = zodPipe(RejectReviewRequest);

@Controller('mod/reviews')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('MODERATOR', 'ADMIN', 'SUPERADMIN')
export class ModReviewsController {
  constructor(private readonly mod: ModReviewsService) {}

  @Get()
  async list(
    @Query(ListPipe)
    q: { cursor?: string; limit: number; status: 'PENDING' | 'APPROVED' | 'REJECTED' },
  ) {
    const page = await this.mod.list(q.status, q.cursor, q.limit);
    return {
      items: page.items,
      page: { nextCursor: page.nextCursor, limit: q.limit },
    };
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  async approve(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') reviewId: string,
  ): Promise<{ ok: true }> {
    return this.mod.approve(actor, reviewId);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  async reject(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') reviewId: string,
    @Body(RejectPipe) body: { reason: string },
  ): Promise<{ ok: true }> {
    return this.mod.reject(actor, reviewId, body.reason);
  }
}
