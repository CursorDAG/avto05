import { Module } from '@nestjs/common';

import { AdminCatalogController } from './admin-catalog.controller.js';
import { AdminGeoController } from './admin-geo.controller.js';

@Module({
  controllers: [AdminCatalogController, AdminGeoController],
})
export class AdminModule {}
