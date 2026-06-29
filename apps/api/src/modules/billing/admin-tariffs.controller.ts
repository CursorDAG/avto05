import {
  CreateTariffRequest,
  UpdateTariffRequest,
} from '@avto05/validators';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

import { Roles } from '../../common/auth/roles.decorator.js';
import { RolesGuard } from '../../common/auth/roles.guard.js';
import { zodPipe } from '../../common/pipes/zod-validation.pipe.js';

import { mapTariff } from './billing.mapper.js';
import { TariffsService } from './tariffs.service.js';

const CreateTariffPipe = zodPipe(CreateTariffRequest);
const UpdateTariffPipe = zodPipe(UpdateTariffRequest);

@Controller({ path: 'admin/tariffs', version: '1' })
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN', 'SUPERADMIN')
export class AdminTariffsController {
  constructor(private readonly tariffs: TariffsService) {}

  @Get()
  async list() {
    const items = await this.tariffs.listAdmin();
    return { items: items.map(mapTariff) };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body(CreateTariffPipe) body: never) {
    const created = await this.tariffs.create(body);
    return mapTariff(created);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body(UpdateTariffPipe) body: never) {
    const updated = await this.tariffs.update(id, body);
    return mapTariff(updated);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    const result = await this.tariffs.deleteOrSoftDeactivate(id);
    return mapTariff(result);
  }
}
