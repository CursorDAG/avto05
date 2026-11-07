import { Module } from '@nestjs/common';

import { BillingModule } from '../../billing/billing.module.js';

import { AdminPromotionCreditsController } from './admin-promotion-credits.controller.js';

@Module({
  imports: [BillingModule],
  controllers: [AdminPromotionCreditsController],
})
export class AdminPromotionCreditsModule {}
