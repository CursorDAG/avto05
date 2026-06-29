import { DeviceDto, RegisterDeviceRequest } from '@avto05/validators';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import type { z } from 'zod';

import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';

import { DevicesService } from './devices.service.js';

@Controller()
@UseGuards(JwtAuthGuard)
export class DevicesController {
  constructor(private readonly svc: DevicesService) {}

  @Get('me/devices')
  async list(@CurrentUser() user: AuthenticatedUser): Promise<z.infer<typeof DeviceDto>[]> {
    return this.svc.list(user.id);
  }

  @Post('me/devices')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe({ schema: RegisterDeviceRequest }))
  async register(
    @Body() body: z.infer<typeof RegisterDeviceRequest>,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<z.infer<typeof DeviceDto>> {
    return this.svc.register(user.id, body);
  }

  @Delete('me/devices/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    await this.svc.remove(user.id, id);
  }
}
