import {
  Body,
  Controller,
  Delete,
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

import { notImplemented } from './not-implemented.js';

@Controller({ path: 'admin', version: '1' })
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('MODERATOR', 'ADMIN', 'SUPERADMIN')
export class AdminGeoController {
  @Post('regions')
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  createRegion(@Body() _body: unknown): never {
    notImplemented();
  }

  @Patch('regions/:isoCode')
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  updateRegion(@Param('isoCode') _isoCode: string, @Body() _body: unknown): never {
    notImplemented();
  }

  @Delete('regions/:isoCode')
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  deleteRegion(@Param('isoCode') _isoCode: string): never {
    notImplemented();
  }

  @Post('cities')
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  createCity(@Body() _body: unknown): never {
    notImplemented();
  }

  @Patch('cities/:id')
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  updateCity(@Param('id') _id: string, @Body() _body: unknown): never {
    notImplemented();
  }

  @Delete('cities/:id')
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  deleteCity(@Param('id') _id: string): never {
    notImplemented();
  }
}
