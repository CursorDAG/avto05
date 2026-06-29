import { Global, Module } from '@nestjs/common';

import { PrismaModule } from '../../prisma/prisma.module.js';

import { AdminConfigController } from './admin-config.controller.js';
import { AdminConfigService } from './admin-config.service.js';

// Global, чтобы ReviewsConfigService и любой другой потребитель мог
// внедрить AdminConfigService без явного импорта модуля.
@Global()
@Module({
  imports: [PrismaModule],
  controllers: [AdminConfigController],
  providers: [AdminConfigService],
  exports: [AdminConfigService],
})
export class AdminConfigModule {}
