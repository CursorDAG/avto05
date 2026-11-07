import { Controller, Get, Inject, Param } from '@nestjs/common';

import { Public } from '../../common/auth/public.decorator.js';
import { RateLimit } from '../../common/throttle/rate-limit.js';

import { GibddService } from './gibdd.service.js';

@Controller('gibdd')
@Public()
@RateLimit('gibdd')
export class GibddController {
  constructor(@Inject(GibddService) private readonly service: GibddService) {}

  @Get(':vin/links')
  links(@Param('vin') vin: string) {
    return this.service.links(vin);
  }
}
