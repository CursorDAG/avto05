import { Module } from '@nestjs/common';

import { AdminCatalogController } from './admin-catalog.controller.js';
import { AdminGeoController } from './admin-geo.controller.js';
import { ModerationModule } from './moderation/moderation.module.js';

@Module({
  imports: [ModerationModule],
  controllers: [AdminCatalogController, AdminGeoController],
})
export class AdminModule {}
