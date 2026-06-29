import { Module } from '@nestjs/common';

import { GibddModule } from '../gibdd/gibdd.module.js';
import { ReportModule } from '../report/report.module.js';
import { VinModule } from '../vin/vin.module.js';

import { VehicleController } from './vehicle.controller.js';
import { VehicleService } from './vehicle.service.js';

@Module({
  imports: [VinModule, ReportModule, GibddModule],
  controllers: [VehicleController],
  providers: [VehicleService],
  exports: [VehicleService],
})
export class VehicleModule {}
