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

@Controller({ path: 'admin/catalog', version: '1' })
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('MODERATOR', 'ADMIN', 'SUPERADMIN')
export class AdminCatalogController {
  @Post('brands')
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  createBrand(@Body() _body: unknown): never {
    notImplemented();
  }

  @Patch('brands/:id')
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  updateBrand(@Param('id') _id: string, @Body() _body: unknown): never {
    notImplemented();
  }

  @Delete('brands/:id')
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  deleteBrand(@Param('id') _id: string): never {
    notImplemented();
  }

  @Post('models')
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  createModel(@Body() _body: unknown): never {
    notImplemented();
  }

  @Patch('models/:id')
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  updateModel(@Param('id') _id: string, @Body() _body: unknown): never {
    notImplemented();
  }

  @Delete('models/:id')
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  deleteModel(@Param('id') _id: string): never {
    notImplemented();
  }

  @Post('generations')
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  createGeneration(@Body() _body: unknown): never {
    notImplemented();
  }

  @Patch('generations/:id')
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  updateGeneration(@Param('id') _id: string, @Body() _body: unknown): never {
    notImplemented();
  }

  @Delete('generations/:id')
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  deleteGeneration(@Param('id') _id: string): never {
    notImplemented();
  }
}
