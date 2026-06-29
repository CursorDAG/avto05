import { Vin } from '@avto05/validators';
import { BadRequestException, Controller, Get, Inject, Param } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

import { Public } from '../../common/auth/public.decorator.js';

import { VehicleService } from './vehicle.service.js';

@Controller('vehicle')
@Public()
@Throttle({ default: { limit: 10, ttl: 60_000 } })
export class VehicleController {
  constructor(@Inject(VehicleService) private readonly service: VehicleService) {}

  @Get('report/:vin')
  async report(@Param('vin') rawVin: string) {
    const parsed = Vin.safeParse(rawVin);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'VIN_INVALID',
        message: parsed.error.issues[0]?.message ?? 'Invalid VIN',
      });
    }
    return this.service.byVin(parsed.data);
  }
}
