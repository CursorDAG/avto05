import { Controller, Get, Inject, Param } from '@nestjs/common';

import { Public } from '../../common/auth/public.decorator.js';

import { VinService } from './vin.service.js';

@Controller('vin')
@Public()
export class VinController {
  constructor(@Inject(VinService) private readonly service: VinService) {}

  @Get(':vin/decode')
  async decode(@Param('vin') vin: string) {
    return this.service.decode(vin);
  }
}
