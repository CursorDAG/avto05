import { AdminListingListQuery } from '@avto05/validators';
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

import { Roles } from '../../../common/auth/roles.decorator.js';
import { RolesGuard } from '../../../common/auth/roles.guard.js';
import { zodPipe } from '../../../common/pipes/zod-validation.pipe.js';

import { AdminListingsService } from './admin-listings.service.js';

const ListPipe = zodPipe(AdminListingListQuery);

@Controller({ path: 'admin/listings', version: '1' })
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('MODERATOR', 'ADMIN', 'SUPERADMIN')
export class AdminListingsController {
  constructor(private readonly listings: AdminListingsService) {}

  @Get()
  async list(@Query(ListPipe) query: typeof AdminListingListQuery._type) {
    return this.listings.list(query);
  }
}
