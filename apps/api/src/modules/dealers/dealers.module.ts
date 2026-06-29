import { Module } from '@nestjs/common';

import { ConfigModule } from '../../config/config.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';

import { DealersController, MeDealerController } from './dealers.controller.js';
import { DealersService } from './dealers.service.js';

@Module({
  imports: [ConfigModule, PrismaModule],
  controllers: [MeDealerController, DealersController],
  providers: [DealersService],
  exports: [DealersService],
})
export class DealersModule {}
