import { Module } from '@nestjs/common';

import { PrismaModule } from '../prisma/prisma.module.js';

import { RecentlyViewedController } from './recently-viewed.controller.js';
import { RecentlyViewedService } from './recently-viewed.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [RecentlyViewedController],
  providers: [RecentlyViewedService],
  exports: [RecentlyViewedService],
})
export class RecentlyViewedModule {}
