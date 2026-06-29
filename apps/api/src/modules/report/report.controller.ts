import { PlateRu, Vin } from '@avto05/validators';
import { BadRequestException, Controller, Get, Inject, Param } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

import { Public } from '../../common/auth/public.decorator.js';

import { ReportService } from './report.service.js';

@Controller('report')
@Public()
@Throttle({ default: { limit: 10, ttl: 60_000 } })
export class ReportController {
  constructor(@Inject(ReportService) private readonly service: ReportService) {}

  @Get('vin/:vin')
  async byVin(@Param('vin') rawVin: string) {
    const parsed = Vin.safeParse(rawVin);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'VIN_INVALID',
        message: parsed.error.issues[0]?.message ?? 'Invalid VIN',
      });
    }
    return this.service.byVin(parsed.data);
  }

  @Get('plate/:plate')
  async byPlate(@Param('plate') rawPlate: string) {
    const parsed = PlateRu.safeParse(rawPlate);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'PLATE_INVALID',
        message: parsed.error.issues[0]?.message ?? 'Invalid plate',
      });
    }
    return this.service.byPlate(parsed.data);
  }
}
