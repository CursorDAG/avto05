import {
  CreateListingRequest,
  ListingFilters,
  ListingSimilarQuery,
  PaginationQuery,
  UpdateListingRequest,
  partListingCreateSchema,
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
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { FastifyReply } from 'fastify';

import { OptionalJwtAuthGuard } from '../../common/auth/optional-jwt.guard.js';
import { Public } from '../../common/auth/public.decorator.js';
import { RequireVerifiedEmailGuard } from '../../common/auth/require-verified-email.guard.js';
import { RequireVerifiedPhoneGuard } from '../../common/auth/require-verified-phone.guard.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator.js';
import { ZodValidationException } from '../../common/exceptions/zod-validation.exception.js';
import { zodPipe } from '../../common/pipes/zod-validation.pipe.js';

import type { ListingDto, ListingListItem } from './listings.mapper.js';
import { ListingsService } from './listings.service.js';
import { ListingSimilarService } from './similar.service.js';

const PaginationParamsPipe = zodPipe(PaginationQuery);
const SimilarQueryPipe = zodPipe(ListingSimilarQuery);
const UpdateListingPipe = zodPipe(UpdateListingRequest);

// [track-V4] Легаси-значения sort от web-клиента (до выравнивания на enum
// ListingSort). Маппинг в enum делается на границе API, чтобы не ломать
// страницу 422 для уже задеплоенных клиентов. Контракт ListingFilters
// остаётся неизменным.
const LEGACY_SORT_MAP: Record<string, string> = {
  freshness: 'DATE_DESC',
  priceAsc: 'PRICE_ASC',
  priceDesc: 'PRICE_DESC',
  relevance: 'RELEVANCE',
};

function sanitizeListQuery(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, unknown> = { ...(raw as Record<string, unknown>) };
  const sort = out.sort;
  if (typeof sort === 'string' && LEGACY_SORT_MAP[sort]) {
    out.sort = LEGACY_SORT_MAP[sort];
  }
  return out;
}

@Controller('listings')
export class ListingsController {
  constructor(
    private readonly listings: ListingsService,
    private readonly similar: ListingSimilarService,
  ) {}

  @Public()
  @Get()
  async list(@Query() rawQuery: unknown): Promise<{
    items: ListingListItem[];
    page: { nextCursor: string | null; limit: number };
  }> {
    const sanitized = sanitizeListQuery(rawQuery);
    const parsed = ListingFilters.safeParse(sanitized);
    if (!parsed.success) {
      throw new ZodValidationException(parsed.error);
    }
    return this.listings.listPublic(parsed.data);
  }

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get(':id')
  async getOne(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ): Promise<ListingDto> {
    return this.listings.getByIdPublic(id, user);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 30, ttl: 24 * 60 * 60 * 1000 } })
  async create(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown): Promise<ListingDto> {
    // [track-W12] Дискриминатор kind: PART|WHEEL → partListingCreateSchema +
    // PartsService путь. По умолчанию (отсутствие kind или kind=VEHICLE) —
    // back-compat-путь CreateListingRequest.
    const kind =
      body && typeof body === 'object' ? (body as Record<string, unknown>).kind : undefined;
    if (kind === 'PART' || kind === 'WHEEL') {
      const parsed = partListingCreateSchema.safeParse(body);
      if (!parsed.success) throw new ZodValidationException(parsed.error);
      return this.listings.createPartDraft(user, parsed.data);
    }
    const parsed = CreateListingRequest.safeParse(body);
    if (!parsed.success) throw new ZodValidationException(parsed.error);
    return this.listings.createDraft(user, parsed.data);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(UpdateListingPipe) body: unknown,
  ): Promise<ListingDto> {
    return this.listings.update(user, id, body as never);
  }

  @Post(':id/submit')
  @UseGuards(RequireVerifiedEmailGuard, RequireVerifiedPhoneGuard)
  @Throttle({ default: { limit: 5, ttl: 60 * 60 * 1000 } })
  async submit(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.listings.submit(user, id);
  }

  @Post(':id/archive')
  async archive(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<{ ok: true }> {
    await this.listings.archive(user, id);
    return { ok: true };
  }

  @Post(':id/sold')
  async markSold(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<{ ok: true }> {
    await this.listings.markSold(user, id);
    return { ok: true };
  }

  @Delete(':id')
  async softDelete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<{ ok: true }> {
    await this.listings.softDelete(user, id);
    return { ok: true };
  }

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get(':id/price-history')
  async priceHistory(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser | undefined) {
    const items = await this.listings.getPriceHistory(id, user);
    return { items };
  }

  @Public()
  @Get(':id/similar')
  async getSimilar(
    @Param('id') id: string,
    @Query(SimilarQueryPipe) query: { limit: number },
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const result = await this.similar.getSimilar(id, query.limit);
    void reply.header('x-cache', result.cached ? 'hit' : 'miss');
    return {
      items: result.items,
      page: { nextCursor: null, limit: result.items.length },
      cached: result.cached,
      generatedAt: result.generatedAt,
    };
  }

  // [W7] Раскрытие контактного телефона. Анонимам тоже отдаём — это
  // публичная функция (как у Avito). Rate-limit: 30 reveal/час с одного IP
  // глобально, плюс 10 reveal/час на одно объявление с одного IP.
  @Public()
  @Post(':id/contact-reveal')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60 * 60 * 1000 } })
  async revealContact(@Param('id') id: string) {
    return this.listings.revealContact(id);
  }
}

@Controller('me')
export class MyListingsController {
  constructor(private readonly listings: ListingsService) {}

  @Get('listings')
  async listMine(
    @CurrentUser() user: AuthenticatedUser,
    @Query(PaginationParamsPipe) query: { cursor?: string; limit: number },
  ) {
    const page = await this.listings.listMine(user, query.cursor, query.limit);
    return {
      items: page.items satisfies ListingListItem[],
      page: { nextCursor: page.nextCursor, limit: query.limit },
    };
  }
}

@Controller('users')
export class UserListingsController {
  constructor(private readonly listings: ListingsService) {}

  @Public()
  @Get(':id/listings')
  async listByUser(
    @Param('id') userId: string,
    @Query(PaginationParamsPipe) query: { cursor?: string; limit: number },
  ) {
    const page = await this.listings.listByAuthorPublic(userId, query.cursor, query.limit);
    return {
      items: page.items satisfies ListingListItem[],
      page: { nextCursor: page.nextCursor, limit: query.limit },
    };
  }
}
