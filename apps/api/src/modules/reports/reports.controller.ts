import { CreateReportRequest } from '@avto05/validators';
import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator.js';
import { zodPipe } from '../../common/pipes/zod-validation.pipe.js';

import { ReportsService } from './reports.service.js';

const CreatePipe = zodPipe(CreateReportRequest);

@Controller({ path: 'reports', version: '1' })
@UseGuards(AuthGuard('jwt'))
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@CurrentUser() user: AuthenticatedUser, @Body(CreatePipe) body: typeof CreateReportRequest._type) {
    return this.reports.create(user, body);
  }
}
