import { Module } from '@nestjs/common';

import { AdminCatalogController } from './admin-catalog.controller.js';
import { AdminGeoController } from './admin-geo.controller.js';
import { AdminListingsModule } from './listings/admin-listings.module.js';
import { ModerationModule } from './moderation/moderation.module.js';
import { AdminPromotionCreditsModule } from './promotion-credits/admin-promotion-credits.module.js';
import { AdminReportsModule } from './reports/admin-reports.module.js';
import { AdminUsersModule } from './users/admin-users.module.js';

@Module({
  imports: [
    ModerationModule,
    AdminListingsModule,
    AdminUsersModule,
    AdminReportsModule,
    AdminPromotionCreditsModule,
  ],
  controllers: [AdminCatalogController, AdminGeoController],
})
export class AdminModule {}
