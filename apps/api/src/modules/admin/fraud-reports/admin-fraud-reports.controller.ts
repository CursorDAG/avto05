// [track-K] Admin Fraud Reports controller.
// /v1/admin/fraud-reports — список + resolve (status RESOLVED|DISMISSED).

import {
  ListFraudReportsQuery,
  ResolveFraudReportRequest,
  type FraudReportListResponse,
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

import { AdminFraudReportsService } from './admin-fraud-reports.service.js';

const ListPipe = zodPipe(ListFraudReportsQuery);
const ResolvePipe = zodPipe(ResolveFraudReportRequest);

type ResolveStatus = 'RESOLVED' | 'DISMISSED';

@Controller({ path: 'admin/fraud-reports', version: '1' })
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('MODERATOR', 'ADMIN', 'SUPERADMIN')
export class AdminFraudReportsController {
  constructor(private readonly svc: AdminFraudReportsService) {}

  @Get()
  async list(
    @Query(ListPipe)
    q: {
      status?: 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED';
      type?:
        | 'PHOTO_DUPLICATE'
        | 'TEXT_DUPLICATE'
        | 'MULTI_ACCOUNT'
        | 'BLACKLIST_HIT'
        | 'HIGH_SCORE';
      cursor?: string;
      limit: number;
    },
  ): Promise<FraudReportListResponse> {
    return this.svc.list(q);
  }

  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  async resolve(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body(ResolvePipe) body: { status: ResolveStatus; note?: string },
  ): Promise<{ ok: true }> {
    await this.svc.resolve(actor.id, id, body.status, body.note);
    return { ok: true };
  }
}
