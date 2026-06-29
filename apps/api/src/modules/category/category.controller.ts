// [track-P] /categories/* — дерево и JSON Schema атрибутов.
// Endpoints публичные. Кэш на стороне клиента через ETag + Cache-Control.

import { CategoryTreeQuery } from '@avto05/validators';
import { Controller, Get, Inject, Param, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import { Public } from '../../common/auth/public.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';

import { CategoryService } from './category.service.js';

const CACHE_CONTROL = 'public, max-age=300, stale-while-revalidate=3600';

type CategoryTreeQueryT = z.infer<typeof CategoryTreeQuery>;

function respond<T>(
  req: FastifyRequest,
  reply: FastifyReply,
  etag: string,
  body: T,
): void {
  void reply.header('cache-control', CACHE_CONTROL);
  void reply.header('etag', etag);
  void reply.header('vary', 'accept-encoding');
  if (req.headers['if-none-match'] === etag) {
    void reply.status(304).send();
    return;
  }
  void reply.send(body);
}

@Controller('categories')
@Public()
export class CategoryController {
  constructor(@Inject(CategoryService) private readonly service: CategoryService) {}

  @Get()
  async tree(
    @Query(new ZodValidationPipe({ schema: CategoryTreeQuery })) query: CategoryTreeQueryT,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const { items, etag } = await this.service.getTree(Boolean(query.includeInactive));
    respond(req, reply, etag, { items });
  }

  @Get(':slug')
  async detail(
    @Param('slug') slug: string,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const { items, etag } = await this.service.getBySlug(slug);
    respond(req, reply, etag, { category: items });
  }

  @Get(':slug/schema')
  async schema(
    @Param('slug') slug: string,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const { items, etag } = await this.service.getSchema(slug);
    respond(req, reply, etag, items);
  }
}
