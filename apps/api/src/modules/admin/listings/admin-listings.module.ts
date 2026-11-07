import { Module } from '@nestjs/common';

import { AdminListingsController } from './admin-listings.controller.js';
import { AdminListingsService } from './admin-listings.service.js';

@Module({
  controllers: [AdminListingsController],
  providers: [AdminListingsService],
})
export class AdminListingsModule {}
