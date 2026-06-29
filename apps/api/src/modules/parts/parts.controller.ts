import { Controller, Get, Param } from '@nestjs/common';

import { Public } from '../../common/auth/public.decorator.js';

import { PartsService } from './parts.service.js';

@Controller('parts')
@Public()
export class PartsController {
  constructor(private readonly parts: PartsService) {}

  @Get('vehicle-by-vin/:vin')
  async vehicleByVin(@Param('vin') vin: string) {
    return this.parts.vehicleByVin(vin);
  }
}
