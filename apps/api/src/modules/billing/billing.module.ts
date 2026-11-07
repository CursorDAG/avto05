import { Module } from '@nestjs/common';

import { PrismaModule } from '../prisma/prisma.module.js';

import { AdminTariffsController } from './admin-tariffs.controller.js';
import { BillingEventsService } from './billing-events.service.js';
import { BillingController, MyOrdersController } from './billing.controller.js';
import { DealerLimitsService } from './dealer-limits.service.js';
import { InlineBillingWorkerHost } from './inline-billing-worker.host.js';
import { OrdersService } from './orders.service.js';
import { PromotionCreditsService } from './promotion-credits.service.js';
import { TariffsService } from './tariffs.service.js';
import { WebhookController } from './webhook.controller.js';
import { YookassaService } from './yookassa.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [
    BillingController,
    MyOrdersController,
    WebhookController,
    AdminTariffsController,
  ],
  providers: [
    TariffsService,
    OrdersService,
    PromotionCreditsService,
    YookassaService,
    BillingEventsService,
    DealerLimitsService,
    InlineBillingWorkerHost,
  ],
  exports: [TariffsService, OrdersService, BillingEventsService, DealerLimitsService, PromotionCreditsService],
})
export class BillingModule {}
