import { Controller, Get, Inject, Param } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

import { Public } from '../../common/auth/public.decorator.js';

import { GibddService } from './gibdd.service.js';

@Controller('gibdd')
@Public()
@Throttle({ default: { limit: 30, ttl: 60_000 } })
export class GibddController {
  constructor(@Inject(GibddService) private readonly service: GibddService) {}

  @Get(':vin/links')
  links(@Param('vin') vin: string) {
    return this.service.links(vin);
  }
}
