// [admin-catalog] CRUD каталога для ручного наполнения (Lada/UAZ/GAZ и т.п.).
//
// Чтение доступно и MODERATOR (как /admin/users), но изменение справочника —
// только ADMIN/SUPERADMIN: у модератора нет задачи править каталог, а ошибка в
// справочнике ломает фильтры на всём сайте.
import {
  AdminBrandListQuery,
  AdminGenerationListQuery,
  AdminModelListQuery,
  AdminTrimListQuery,
  CreateBrandRequest,
  CreateGenerationRequest,
  CreateModelRequest,
  CreateTrimRequest,
  UpdateBrandRequest,
  UpdateGenerationRequest,
  UpdateModelRequest,
  UpdateTrimRequest,
} from '@avto05/validators';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { FastifyRequest } from 'fastify';

import { Roles } from '../../../common/auth/roles.decorator.js';
import { RolesGuard } from '../../../common/auth/roles.guard.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../common/decorators/current-user.decorator.js';
import { zodPipe } from '../../../common/pipes/zod-validation.pipe.js';

import { AdminCatalogService, type ActorMeta } from './admin-catalog.service.js';

const BrandListPipe = zodPipe(AdminBrandListQuery);
const BrandCreatePipe = zodPipe(CreateBrandRequest);
const BrandUpdatePipe = zodPipe(UpdateBrandRequest);
const ModelListPipe = zodPipe(AdminModelListQuery);
const ModelCreatePipe = zodPipe(CreateModelRequest);
const ModelUpdatePipe = zodPipe(UpdateModelRequest);
const GenerationListPipe = zodPipe(AdminGenerationListQuery);
const GenerationCreatePipe = zodPipe(CreateGenerationRequest);
const GenerationUpdatePipe = zodPipe(UpdateGenerationRequest);
const TrimListPipe = zodPipe(AdminTrimListQuery);
const TrimCreatePipe = zodPipe(CreateTrimRequest);
const TrimUpdatePipe = zodPipe(UpdateTrimRequest);

function actorMeta(req: FastifyRequest): ActorMeta {
  return {
    ip: (req.ip || '0.0.0.0').toString(),
    userAgent: (req.headers['user-agent'] as string | undefined) ?? 'unknown',
  };
}

@Controller({ path: 'admin/catalog', version: '1' })
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('MODERATOR', 'ADMIN', 'SUPERADMIN')
export class AdminCatalogController {
  constructor(private readonly catalog: AdminCatalogService) {}

  // ---- Brands ----

  @Get('brands')
  async listBrands(@Query(BrandListPipe) query: typeof AdminBrandListQuery._type) {
    return this.catalog.listBrands(query);
  }

  @Get('brands/:id')
  async getBrand(@Param('id') id: string) {
    return this.catalog.getBrand(id);
  }

  @Post('brands')
  @Roles('ADMIN', 'SUPERADMIN')
  async createBrand(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(BrandCreatePipe) body: typeof CreateBrandRequest._type,
    @Req() req: FastifyRequest,
  ) {
    return this.catalog.createBrand(actor.id, body, actorMeta(req));
  }

  @Patch('brands/:id')
  @Roles('ADMIN', 'SUPERADMIN')
  async updateBrand(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body(BrandUpdatePipe) body: typeof UpdateBrandRequest._type,
    @Req() req: FastifyRequest,
  ) {
    return this.catalog.updateBrand(actor.id, id, body, actorMeta(req));
  }

  @Delete('brands/:id')
  @Roles('ADMIN', 'SUPERADMIN')
  async deleteBrand(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
  ) {
    return this.catalog.deleteBrand(actor.id, id, actorMeta(req));
  }

  // ---- Models ----

  @Get('models')
  async listModels(@Query(ModelListPipe) query: typeof AdminModelListQuery._type) {
    return this.catalog.listModels(query);
  }

  @Get('models/:id')
  async getModel(@Param('id') id: string) {
    return this.catalog.getModel(id);
  }

  @Post('models')
  @Roles('ADMIN', 'SUPERADMIN')
  async createModel(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(ModelCreatePipe) body: typeof CreateModelRequest._type,
    @Req() req: FastifyRequest,
  ) {
    return this.catalog.createModel(actor.id, body, actorMeta(req));
  }

  @Patch('models/:id')
  @Roles('ADMIN', 'SUPERADMIN')
  async updateModel(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body(ModelUpdatePipe) body: typeof UpdateModelRequest._type,
    @Req() req: FastifyRequest,
  ) {
    return this.catalog.updateModel(actor.id, id, body, actorMeta(req));
  }

  @Delete('models/:id')
  @Roles('ADMIN', 'SUPERADMIN')
  async deleteModel(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
  ) {
    return this.catalog.deleteModel(actor.id, id, actorMeta(req));
  }

  // ---- Generations ----

  @Get('generations')
  async listGenerations(@Query(GenerationListPipe) query: typeof AdminGenerationListQuery._type) {
    return this.catalog.listGenerations(query);
  }

  @Get('generations/:id')
  async getGeneration(@Param('id') id: string) {
    return this.catalog.getGeneration(id);
  }

  @Post('generations')
  @Roles('ADMIN', 'SUPERADMIN')
  async createGeneration(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(GenerationCreatePipe) body: typeof CreateGenerationRequest._type,
    @Req() req: FastifyRequest,
  ) {
    return this.catalog.createGeneration(actor.id, body, actorMeta(req));
  }

  @Patch('generations/:id')
  @Roles('ADMIN', 'SUPERADMIN')
  async updateGeneration(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body(GenerationUpdatePipe) body: typeof UpdateGenerationRequest._type,
    @Req() req: FastifyRequest,
  ) {
    return this.catalog.updateGeneration(actor.id, id, body, actorMeta(req));
  }

  @Delete('generations/:id')
  @Roles('ADMIN', 'SUPERADMIN')
  async deleteGeneration(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
  ) {
    return this.catalog.deleteGeneration(actor.id, id, actorMeta(req));
  }

  // ---- Trims ----

  @Get('trims')
  async listTrims(@Query(TrimListPipe) query: typeof AdminTrimListQuery._type) {
    return this.catalog.listTrims(query);
  }

  @Post('trims')
  @Roles('ADMIN', 'SUPERADMIN')
  async createTrim(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(TrimCreatePipe) body: typeof CreateTrimRequest._type,
    @Req() req: FastifyRequest,
  ) {
    return this.catalog.createTrim(actor.id, body, actorMeta(req));
  }

  @Patch('trims/:id')
  @Roles('ADMIN', 'SUPERADMIN')
  async updateTrim(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Body(TrimUpdatePipe) body: typeof UpdateTrimRequest._type,
    @Req() req: FastifyRequest,
  ) {
    return this.catalog.updateTrim(actor.id, id, body, actorMeta(req));
  }

  @Delete('trims/:id')
  @Roles('ADMIN', 'SUPERADMIN')
  async deleteTrim(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
  ) {
    return this.catalog.deleteTrim(actor.id, id, actorMeta(req));
  }
}
