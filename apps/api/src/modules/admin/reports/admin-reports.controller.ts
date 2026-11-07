import { AdminReportListQuery, ResolveReportRequest } from '@avto05/validators';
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

import { AdminReportsService } from './admin-reports.service.js';

const ListPipe = zodPipe(AdminReportListQuery);
const ResolvePipe = zodPipe(ResolveReportRequest);

@Controller({ path: 'admin/reports', version: '1' })
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('MODERATOR', 'ADMIN', 'SUPERADMIN')
export class AdminReportsController {
  constructor(private readonly reports: AdminReportsService) {}

  @Get()
  async list(@Query(ListPipe) query: typeof AdminReportListQuery._type) {
    return this.reports.list(query);
  }

  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  async resolve(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body(ResolvePipe) body: typeof ResolveReportRequest._type,
  ) {
    return this.reports.resolve(actor.id, id, body);
  }
}
