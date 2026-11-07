import {
  BrandsPopularQuery,
  BrandsQuery,
  CitiesPopularQuery,
  CitySearchQuery,
  Id,
  SuggestQuery,
} from '@avto05/validators';
import {
  BadRequestException,
  Controller,
  Get,
  Inject,
  Param,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import { Public } from '../../common/auth/public.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';

import { CatalogService } from './catalog.service.js';

const CACHE_CONTROL_LONG = 'public, max-age=3600, stale-while-revalidate=86400';
const CACHE_CONTROL_SUGGEST = 'public, max-age=60, stale-while-revalidate=300';
// [W3] Счётчики на главной — короткий кеш, чтобы новые публикации появлялись в
// течение пары минут; SWR=10 минут смягчает пики (плюс кеш внутри сервиса).
const CACHE_CONTROL_POPULAR = 'public, max-age=120, stale-while-revalidate=600';

type SuggestQueryT = z.infer<typeof SuggestQuery>;
type CitySearchQueryT = z.infer<typeof CitySearchQuery>;
type BrandsQueryT = z.infer<typeof BrandsQuery>;
type BrandsPopularQueryT = z.infer<typeof BrandsPopularQuery>;
type CitiesPopularQueryT = z.infer<typeof CitiesPopularQuery>;

function respond<T>(
  req: FastifyRequest,
  reply: FastifyReply,
  etag: string,
  cacheControl: string,
  body: T,
): void {
  void reply.header('cache-control', cacheControl);
  void reply.header('etag', etag);
  void reply.header('vary', 'accept-encoding');
  if (req.headers['if-none-match'] === etag) {
    void reply.status(304).send();
    return;
  }
  void reply.send(body);
}

@Controller('catalog')
@Public()
export class CatalogController {
  constructor(@Inject(CatalogService) private readonly service: CatalogService) {}

  @Get('brands')
  async brands(
    @Query(new ZodValidationPipe({ schema: BrandsQuery })) query: BrandsQueryT,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const { items, etag } = await this.service.listBrands(query.regionIso);
    respond(req, reply, etag, CACHE_CONTROL_LONG, { items });
  }

  // [W3] Топ марок по числу PUBLISHED-объявлений. Используется на главной
  // странице для сетки «Популярные марки». Марки без объявлений не попадают.
  @Get('brands/popular')
  async popularBrands(
    @Query(new ZodValidationPipe({ schema: BrandsPopularQuery })) query: BrandsPopularQueryT,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const { items, etag } = await this.service.listPopularBrands(query.limit);
    respond(req, reply, etag, CACHE_CONTROL_POPULAR, { items });
  }

  @Get('brands/:id/models')
  async modelsOfBrand(
    @Param('id', new ZodValidationPipe({ schema: Id })) brandId: string,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const { items, etag } = await this.service.listModels(brandId);
    respond(req, reply, etag, CACHE_CONTROL_LONG, { items });
  }

  @Get('models/:id/generations')
  async generationsOfModel(
    @Param('id', new ZodValidationPipe({ schema: Id })) modelId: string,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const { items, etag } = await this.service.listGenerations(modelId);
    respond(req, reply, etag, CACHE_CONTROL_LONG, { items });
  }

  @Get('models/:id/trims')
  async trimsOfModel(
    @Param('id', new ZodValidationPipe({ schema: Id })) modelId: string,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const { items, etag } = await this.service.listTrimsByModel(modelId);
    respond(req, reply, etag, CACHE_CONTROL_LONG, { items });
  }

  @Get('regions')
  async regions(@Req() req: FastifyRequest, @Res() reply: FastifyReply): Promise<void> {
    const { items, etag } = await this.service.listRegions();
    respond(req, reply, etag, CACHE_CONTROL_LONG, { items });
  }

  @Get('regions/:id/cities')
  async citiesOfRegion(
    @Param('id', new ZodValidationPipe({ schema: Id })) regionId: string,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const { items, etag } = await this.service.listCities(regionId);
    respond(req, reply, etag, CACHE_CONTROL_LONG, { items });
  }

  // [W1] Autocomplete-поиск населённых пунктов по подстроке. Используется в
  // форме создания/редактирования объявления как combobox городов. Кэш
  // короткий (TTL_SUGGEST = 60s) — каталог нас. пунктов редко меняется, но
  // инвалидация по ключу запроса делает его эффективно свежим.
  @Get('cities/nearest')
  async nearestCity(
    @Query('lat') latRaw: string | undefined,
    @Query('lng') lngRaw: string | undefined,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const lat = Number(latRaw);
    const lng = Number(lngRaw);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    ) {
      throw new BadRequestException('lat и lng обязательны и должны быть корректными');
    }
    const { result, etag } = await this.service.nearestCity(lat, lng);
    respond(req, reply, etag, CACHE_CONTROL_LONG, result);
  }

  @Get('cities/search')
  async searchCities(
    @Query(new ZodValidationPipe({ schema: CitySearchQuery })) query: CitySearchQueryT,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const { items, etag } = await this.service.searchCities(query.q, query.regionId, query.limit);
    respond(req, reply, etag, CACHE_CONTROL_SUGGEST, { items });
  }

  // [W3] Топ городов по числу PUBLISHED-объявлений, опционально по ISO региона.
  @Get('cities/popular')
  async popularCities(
    @Query(new ZodValidationPipe({ schema: CitiesPopularQuery })) query: CitiesPopularQueryT,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const { items, etag } = await this.service.listPopularCities(query.regionIso, query.limit);
    respond(req, reply, etag, CACHE_CONTROL_POPULAR, { items });
  }

  @Get('categories')
  async categories(@Req() req: FastifyRequest, @Res() reply: FastifyReply): Promise<void> {
    const { items, etag } = await this.service.listCategories();
    respond(req, reply, etag, CACHE_CONTROL_LONG, { items });
  }

  // [W3] Счётчики PUBLISHED-объявлений по активным категориям.
  @Get('categories/counts')
  async categoryCounts(@Req() req: FastifyRequest, @Res() reply: FastifyReply): Promise<void> {
    const { items, etag } = await this.service.listCategoryCounts();
    respond(req, reply, etag, CACHE_CONTROL_POPULAR, { items });
  }
}

@Controller('search')
@Public()
export class SearchSuggestController {
  constructor(@Inject(CatalogService) private readonly service: CatalogService) {}

  @Get('suggest')
  async suggest(
    @Query(new ZodValidationPipe({ schema: SuggestQuery })) query: SuggestQueryT,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const { items, etag } = await this.service.suggest(query.q, query.types);
    respond(req, reply, etag, CACHE_CONTROL_SUGGEST, { items });
  }
}
