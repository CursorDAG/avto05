import { Module } from '@nestjs/common';

import { GibddController } from './gibdd.controller.js';
import { GibddService } from './gibdd.service.js';

@Module({
  controllers: [GibddController],
  providers: [GibddService],
  exports: [GibddService],
})
export class GibddModule {}
