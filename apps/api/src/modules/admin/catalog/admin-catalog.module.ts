import { Module } from '@nestjs/common';

import { CatalogModule } from '../../catalog/catalog.module.js';

import { AdminCatalogController } from './admin-catalog.controller.js';
import { AdminCatalogService } from './admin-catalog.service.js';

@Module({
  // CatalogModule даёт CatalogService — после ручной правки справочника нужно
  // сбросить Redis-кеши catalog:* (иначе сайт час показывает старый каталог).
  imports: [CatalogModule],
  controllers: [AdminCatalogController],
  providers: [AdminCatalogService],
})
export class AdminCatalogModule {}
