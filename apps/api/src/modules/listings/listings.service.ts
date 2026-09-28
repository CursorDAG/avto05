import { Prisma, type Listing, type ListingPhoto } from '@avto05/db';
import type {
  CreateListingRequest as CreateListingRequestSchema,
  ListingFilters as ListingFiltersSchema,
  UpdateListingRequest as UpdateListingRequestSchema,
  ListingPriceHistoryItem as ListingPriceHistoryItemSchema,
  PartListingCreateInput,
} from '@avto05/validators';
import { validatePartAttributesAgainstSchema } from '@avto05/validators';
import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { z } from 'zod';

import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { AdminConfigService } from '../admin/config/admin-config.service.js';
import { PostHogService } from '../analytics/posthog.service.js';
import { PrismaService } from '../prisma/prisma.service.js';


import { ListingHistoryService } from './history.service.js';
import {
  mapListingToDto,
  mapListingToListItem,
  type ListingDto,
  type ListingListItem,
  type ListingWithPhotos,
} from './listings.mapper.js';
import { MeiliSearchService } from './meili-search.service.js';
import { SearchIndexEventsService } from './search-index-events.service.js';
import { generateShortId, isShortId } from './short-id.js';
import { assertTransition } from './state-machine.js';

type CreateListingInput = z.infer<typeof CreateListingRequestSchema>;
type UpdateListingInput = z.infer<typeof UpdateListingRequestSchema>;
type PriceHistoryItem = z.infer<typeof ListingPriceHistoryItemSchema>;
type ListingFiltersInput = z.infer<typeof ListingFiltersSchema>;

const STAFF_ROLES = new Set(['MODERATOR', 'ADMIN', 'SUPERADMIN']);

const SHORT_ID_MAX_TRIES = 8;

const LIST_PAGE_LIMIT = 20;
const LIST_PAGE_LIMIT_MAX = 100;

// [track-D-phase4] Поля, попадающие в Meili-документ (см.
// apps/worker/src/search/listing-document.ts). Реиндекс на update триггерится
// только если изменилось хотя бы одно из этих полей — экономим nop'ы для
// сервисных правок (lat/lng, color и т.п. в индексе не участвуют).
const INDEXED_UPDATE_KEYS = new Set<keyof UpdateListingInput>([
  'title',
  'description',
  'price',
  'currency',
  'year',
  'mileage',
  'brandId',
  'modelId',
  'cityId',
  'regionId',
  'bodyType',
  'fuelType',
  'transmission',
  'drive',
]);

function hasIndexedFieldChange(input: UpdateListingInput): boolean {
  for (const key of Object.keys(input) as Array<keyof UpdateListingInput>) {
    if (input[key] !== undefined && INDEXED_UPDATE_KEYS.has(key)) return true;
  }
  return false;
}

// Zod-контракт помечает regionId/cityId как optional для DRAFT, но колонки
// Listing.regionId/cityId в БД NOT NULL — без них Prisma падает 500-кой.
function requireLocation(input: { regionId?: string; cityId?: string }): {
  regionId: string;
  cityId: string;
} {
  const errors: Array<{ path: string; code: string; message: string }> = [];
  if (!input.regionId) errors.push({ path: 'regionId', code: 'required', message: 'Укажите регион.' });
  if (!input.cityId) errors.push({ path: 'cityId', code: 'required', message: 'Укажите город.' });
  if (!input.regionId || !input.cityId) {
    throw new HttpException(
      {
        type: 'https://avto05.ru/errors/validation',
        title: 'Validation failed',
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        detail: 'Укажите регион и город.',
        errors,
      },
      HttpStatus.UNPROCESSABLE_ENTITY,
    );
  }
  return { regionId: input.regionId, cityId: input.cityId };
}

// [W7] Нормализация в E.164 для RU/RU-likе номеров. Принимает любой формат
// ("+7 (928) 000-00-00", "8 928 000 00 00", "79280000000") → "+79280000000".
function normalizePhoneE164(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 11 && (digits.startsWith('7') || digits.startsWith('8'))) {
    return `+7${digits.slice(1)}`;
  }
  if (digits.length === 10) {
    return `+7${digits}`;
  }
  // Неизвестный формат — возвращаем с плюсом, не ломаемся.
  return raw.startsWith('+') ? raw : `+${digits}`;
}

function formatRussianPhone(e164: string): string {
  const m = /^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(e164);
  if (!m) return e164;
  return `+7 (${m[1]}) ${m[2]}-${m[3]}-${m[4]}`;
}

@Injectable()
export class ListingsService {
  private readonly logger = new Logger(ListingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly history: ListingHistoryService,
    // [track-K] EventEmitter2 уже зарегистрирован глобально в AppModule (трек G).
    private readonly events: EventEmitter2,
    // [track-Q3] PostHog server-side analytics. AnalyticsModule глобальный.
    private readonly analytics: PostHogService,
    // [track-D-phase4] publisher в BullMQ очередь `listing.promotion-changed`
    // для Meili-реиндексации на CRUD событиях. Не failure-path: даже если
    // публикация в Redis упадёт, CRUD ответит успехом — дрейф закроет
    // `backfill-meili.ts`.
    private readonly searchIndex: SearchIndexEventsService,
    // [track-V4] Read-only Meili клиент для публичного GET /listings.
    // Опциональный: если MEILI_HOST не задан — `.enabled=false` и
    // free-text search уходит в Prisma fallback (ILIKE по title).
    private readonly meili: MeiliSearchService,
    // [production-ready] AdminConfig для проверки moderation.listingsRequireApproval
    private readonly config: AdminConfigService,
  ) {}

  async createDraft(
    user: AuthenticatedUser,
    input: CreateListingInput,
  ): Promise<ListingDto> {
    if (input.vehicleAccounting === 'KG_QUOTA' && input.fuelType !== 'ELECTRIC') {
      throw new HttpException(
        {
          type: 'https://avto05.ru/errors/validation',
          title: 'Validation failed',
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          detail: 'Квота доступна только для электромобилей.',
          errors: [{ path: 'fuelType', code: 'quota_requires_electric', message: 'Для квоты укажите электромобиль.' }],
        },
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    const refs = await this.resolveCatalogRefs(input);
    const shortId = await this.allocateShortId();

    const created = await this.prisma.$transaction(async (tx) => {
      const listing = await tx.listing.create({
        data: {
          shortId,
          authorId: user.id,
          categoryId: refs.categoryId,
          brandId: refs.brand?.id ?? null,
          brandName: refs.brand?.name ?? null,
          modelId: refs.model?.id ?? null,
          modelName: refs.model?.name ?? null,
          generationId: input.generationId ?? null,
          trimId: input.trimId ?? null,
          title:
            input.title ??
            this.composeTitle(
              refs.brand?.name ?? null,
              refs.model?.name ?? null,
              input.year ?? null,
            ),
          description: input.description ?? '',
          price: input.price ?? '0',
          currency: input.currency ?? 'RUB',
          isNegotiable: input.isNegotiable ?? false,
          isExchange: input.isExchange ?? false,
          year: input.year ?? null,
          mileage: input.mileage ?? null,
          vin: input.vin ?? null,
          govPlate: input.govPlate ?? null,
          bodyType: input.bodyType ?? null,
          fuelType: input.fuelType ?? null,
          transmission: input.transmission ?? null,
          drive: input.drive ?? null,
          enginePower: input.enginePower ?? null,
          engineVolume: input.engineVolume ?? null,
          color: input.color ?? null,
          ownersCount: input.ownersCount ?? null,
          hasPts: input.hasPts ?? null,
          ptsType: input.ptsType ?? null,
          vehicleAccounting: input.vehicleAccounting ?? (input.customsCleared === false ? 'KG_TPO' : 'RU'),
          customsCleared:
            (input.vehicleAccounting ?? (input.customsCleared === false ? 'KG_TPO' : 'RU')) !==
              'KG_TPO' &&
            (input.vehicleAccounting ?? (input.customsCleared === false ? 'KG_TPO' : 'RU')) !==
              'KG_QUOTA',
          condition: input.condition ?? null,
          regionId: refs.region.id,
          regionName: refs.region.name,
          cityId: refs.city.id,
          cityName: refs.city.name,
          lat: input.lat ?? null,
          lng: input.lng ?? null,
          attributes: (input.attributes ?? {}) as Prisma.InputJsonValue,
          status: 'DRAFT',
        },
        include: { photos: true },
      });

      await this.history.record(
        {
          listingId: listing.id,
          actorId: user.id,
          actorRole: user.role,
          action: 'CREATED',
          toState: { status: 'DRAFT' },
        },
        tx,
      );

      return listing;
    });

    this.analytics.capture({
      distinctId: user.id,
      event: 'listing_created',
      properties: {
        listingId: created.id,
        categoryId: created.categoryId,
        brandId: created.brandId,
        modelId: created.modelId,
        regionId: created.regionId,
        price: created.price?.toString(),
        currency: created.currency,
      },
    });

    return mapListingToDto(created);
  }

  // [track-W12] Parts API — создание DRAFT для kind=PART|WHEEL. Контракт
  // partListingCreateSchema из @avto05/validators (W11) уже отвалидировал
  // Zod-границы. Здесь — резолв категории по slug, динамическая валидация
  // attributes против Category.attributesSchema, проверка существования
  // brand/model/generation в compatibleVehicles, транзакция Listing +
  // createMany ListingPartCompat.
  async createPartDraft(
    user: AuthenticatedUser,
    input: PartListingCreateInput,
  ): Promise<ListingDto> {
    const category = await this.prisma.category.findUnique({
      where: { slug: input.partCategorySlug },
      select: { id: true, slug: true, attributesSchema: true },
    });
    if (!category || !category.slug.startsWith('parts/')) {
      throw new NotFoundException(
        `Parts category not found: ${input.partCategorySlug}`,
      );
    }

    const attrResult = validatePartAttributesAgainstSchema(
      input.attributes ?? {},
      category.attributesSchema,
    );
    if (!attrResult.ok) {
      throw new HttpException(
        {
          type: 'https://avto05.ru/errors/validation',
          title: 'Validation failed',
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          detail: 'Part attributes do not match category schema.',
          errors: attrResult.errors.map((e) => ({
            path: `attributes.${e.path}`,
            code: 'invalid_attribute',
            message: e.message,
          })),
        },
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const { regionId, cityId } = requireLocation(input);
    const region = await this.prisma.region.findUnique({
      where: { id: regionId },
      select: { id: true, name: true },
    });
    if (!region) throw new NotFoundException('Region not found');
    const city = await this.prisma.city.findUnique({
      where: { id: cityId },
      select: { id: true, name: true, regionId: true },
    });
    if (!city) throw new NotFoundException('City not found');
    if (city.regionId !== region.id) {
      throw new ConflictException('City does not belong to the given region');
    }

    const compatRows = await this.resolvePartCompatibility(
      input.compatibleVehicles,
    );

    const shortId = await this.allocateShortId();

    const created = await this.prisma.$transaction(async (tx) => {
      const listing = await tx.listing.create({
        data: {
          shortId,
          authorId: user.id,
          categoryId: category.id,
          brandId: null,
          brandName: null,
          modelId: null,
          modelName: null,
          generationId: null,
          trimId: null,
          title: input.title,
          description: input.description ?? '',
          price: input.price ?? '0',
          currency: input.currency ?? 'RUB',
          isNegotiable: input.isNegotiable ?? false,
          isExchange: input.isExchange ?? false,
          year: null,
          mileage: null,
          vehicleAccounting: input.vehicleAccounting ?? (input.customsCleared === false ? 'KG_TPO' : 'RU'),
          customsCleared:
            (input.vehicleAccounting ?? (input.customsCleared === false ? 'KG_TPO' : 'RU')) !==
              'KG_TPO' &&
            (input.vehicleAccounting ?? (input.customsCleared === false ? 'KG_TPO' : 'RU')) !==
              'KG_QUOTA',
          regionId: region.id,
          regionName: region.name,
          cityId: city.id,
          cityName: city.name,
          lat: input.lat ?? null,
          lng: input.lng ?? null,
          attributes: attrResult.data as Prisma.InputJsonValue,
          status: 'DRAFT',
          kind: input.kind,
          partCondition: input.partCondition,
          partOriginality: input.partOriginality ?? null,
          partNumber: input.partNumber ?? null,
          partBrand: input.partBrand ?? null,
          partCategorySlug: category.slug,
        },
        include: { photos: true },
      });

      if (compatRows.length > 0) {
        await tx.listingPartCompat.createMany({
          data: compatRows.map((row) => ({
            listingId: listing.id,
            brandId: row.brandId,
            modelId: row.modelId ?? null,
            generationId: row.generationId ?? null,
            yearFrom: row.yearFrom ?? null,
            yearTo: row.yearTo ?? null,
          })),
        });
      }

      await this.history.record(
        {
          listingId: listing.id,
          actorId: user.id,
          actorRole: user.role,
          action: 'CREATED',
          toState: { status: 'DRAFT', kind: input.kind },
        },
        tx,
      );

      const partCompat = await tx.listingPartCompat.findMany({
        where: { listingId: listing.id },
      });
      return { ...listing, partCompat };
    });

    this.analytics.capture({
      distinctId: user.id,
      event: 'listing_created',
      properties: {
        listingId: created.id,
        categoryId: created.categoryId,
        kind: created.kind,
        partCategorySlug: created.partCategorySlug,
        partCondition: created.partCondition,
        partOriginality: created.partOriginality,
        compatibleVehiclesCount: compatRows.length,
        regionId: created.regionId,
        price: created.price?.toString(),
        currency: created.currency,
      },
    });

    return mapListingToDto(created);
  }

  // [track-W12] Резолв и валидация compatibleVehicles. Каждая запись:
  // brand обязателен; model, если указана, должна принадлежать brand;
  // generation, если указана, должна принадлежать model.
  private async resolvePartCompatibility(
    entries: PartListingCreateInput['compatibleVehicles'],
  ): Promise<PartListingCreateInput['compatibleVehicles']> {
    if (!entries || entries.length === 0) return [];

    const brandIds = Array.from(new Set(entries.map((e) => e.brandId)));
    const modelIds = Array.from(
      new Set(
        entries
          .map((e) => e.modelId)
          .filter((v): v is string => typeof v === 'string'),
      ),
    );
    const generationIds = Array.from(
      new Set(
        entries
          .map((e) => e.generationId)
          .filter((v): v is string => typeof v === 'string'),
      ),
    );

    const [brands, models, generations] = await Promise.all([
      this.prisma.brand.findMany({
        where: { id: { in: brandIds } },
        select: { id: true },
      }),
      modelIds.length > 0
        ? this.prisma.model.findMany({
            where: { id: { in: modelIds } },
            select: { id: true, brandId: true },
          })
        : Promise.resolve([] as Array<{ id: string; brandId: string }>),
      generationIds.length > 0
        ? this.prisma.generation.findMany({
            where: { id: { in: generationIds } },
            select: { id: true, modelId: true },
          })
        : Promise.resolve([] as Array<{ id: string; modelId: string }>),
    ]);

    const brandSet = new Set(brands.map((b) => b.id));
    const modelById = new Map(models.map((m) => [m.id, m.brandId]));
    const generationById = new Map(generations.map((g) => [g.id, g.modelId]));

    for (const entry of entries) {
      if (!brandSet.has(entry.brandId)) {
        throw new NotFoundException(`Brand not found: ${entry.brandId}`);
      }
      if (entry.modelId) {
        const modelBrand = modelById.get(entry.modelId);
        if (!modelBrand) {
          throw new NotFoundException(`Model not found: ${entry.modelId}`);
        }
        if (modelBrand !== entry.brandId) {
          throw new ConflictException(
            `Model ${entry.modelId} does not belong to brand ${entry.brandId}`,
          );
        }
      }
      if (entry.generationId) {
        const genModel = generationById.get(entry.generationId);
        if (!genModel) {
          throw new NotFoundException(
            `Generation not found: ${entry.generationId}`,
          );
        }
        if (entry.modelId && genModel !== entry.modelId) {
          throw new ConflictException(
            `Generation ${entry.generationId} does not belong to model ${entry.modelId}`,
          );
        }
      }
    }

    return entries;
  }

  async update(
    user: AuthenticatedUser,
    idOrShortId: string,
    input: UpdateListingInput,
  ): Promise<ListingDto> {
    const existing = await this.findOwnedOrThrow(user, idOrShortId);
    const nextVehicleAccounting = input.vehicleAccounting ?? existing.vehicleAccounting;
    if (nextVehicleAccounting === 'KG_QUOTA' && (input.fuelType ?? existing.fuelType) !== 'ELECTRIC') {
      throw new HttpException(
        {
          type: 'https://avto05.ru/errors/validation',
          title: 'Validation failed',
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          detail: 'Квота доступна только для электромобилей.',
          errors: [{ path: 'fuelType', code: 'quota_requires_electric', message: 'Для квоты укажите электромобиль.' }],
        },
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    const refs = await this.resolveCatalogRefsPartial(input);

    const priceChanged =
      input.price !== undefined &&
      this.normalizeMoney(input.price) !== this.normalizeMoney(existing.price);

    const currencyChanged =
      input.currency !== undefined && input.currency !== existing.currency;

    const indexedChanged = hasIndexedFieldChange(input);

    const updated = await this.prisma.$transaction(async (tx) => {
      const data: Prisma.ListingUpdateInput = {};

      this.applyUpdate(data, input, refs);

      const next = await tx.listing.update({
        where: { id: existing.id },
        data,
        include: { photos: true },
      });

      await this.history.record(
        {
          listingId: next.id,
          actorId: user.id,
          actorRole: user.role,
          action: 'UPDATED',
          fromState: { fields: Object.keys(input) },
          toState: { status: next.status },
        },
        tx,
      );

      if ((priceChanged || currencyChanged) && next.status === 'PUBLISHED') {
        await this.history.record(
          {
            listingId: next.id,
            actorId: user.id,
            actorRole: user.role,
            action: 'PRICE_CHANGED',
            fromState: {
              price: existing.price.toString(),
              currency: existing.currency,
            },
            toState: {
              price: next.price.toString(),
              currency: next.currency,
            },
          },
          tx,
        );

        await tx.priceHistory.create({
          data: {
            listingId: next.id,
            oldPrice: existing.price,
            newPrice: next.price,
            currency: next.currency,
          },
        });
      }

      return next;
    });

    // [track-D-phase4] Meili-reindex только для публичных листингов. На DRAFT/
    // SUBMITTED/NEEDS_EDIT листингах документы в индексе не живут, нечего и
    // апдейтить.
    if (indexedChanged && updated.status === 'PUBLISHED' && !updated.deletedAt) {
      await this.searchIndex.emitListingChanged(updated.id, 'upsert');
    }

    return mapListingToDto(updated);
  }

  async submit(
    user: AuthenticatedUser,
    idOrShortId: string,
  ): Promise<{ id: string; status: 'SUBMITTED' | 'PUBLISHED'; requiresPhoneVerification: boolean }> {
    const existing = await this.findOwnedOrThrow(user, idOrShortId);
    assertTransition(existing.status, 'SUBMITTED');

    this.assertReadyForSubmission(existing);

    // Ключ тот же, что сидируется и редактируется в админке (/config). Отсутствие
    // записи = премодерация выключена: на старте объявления публикуются сразу.
    const moderationEnabled =
      (await this.config.get<boolean>('moderation.listingsRequireApproval', false)) === true;
    const targetStatus = moderationEnabled ? 'SUBMITTED' : 'PUBLISHED';

    await this.prisma.$transaction(async (tx) => {
      await tx.listing.update({
        where: { id: existing.id },
        data: {
          status: targetStatus,
          publishedAt: moderationEnabled ? null : new Date(),
        },
      });
      await this.history.record(
        {
          listingId: existing.id,
          actorId: user.id,
          actorRole: user.role,
          action: 'SUBMITTED',
          fromState: { status: existing.status },
          toState: { status: targetStatus },
        },
        tx,
      );
    });

    const requiresPhoneVerification = await this.requiresPhoneVerification(user.id);

    // [track-K] Эмит для антифрод-листенера: запускает text-simhash и scoring
    // jobs. Не блокирует ответ: in-process EventEmitter2 + persisted BullMQ.
    this.events.emit('listing.submitted', {
      listingId: existing.id,
      authorId: user.id,
    });

    if (!moderationEnabled) {
      await this.searchIndex.emitListingChanged(existing.id, 'upsert');
    }

    return {
      id: existing.id,
      status: targetStatus,
      requiresPhoneVerification,
    };
  }

  async archive(user: AuthenticatedUser, idOrShortId: string): Promise<void> {
    await this.transitionOwned(user, idOrShortId, 'ARCHIVED', 'ARCHIVED');
  }

  async markSold(user: AuthenticatedUser, idOrShortId: string): Promise<void> {
    const existing = await this.findOwnedOrThrow(user, idOrShortId);
    await this.transitionOwned(user, idOrShortId, 'SOLD', 'SOLD');
    this.analytics.capture({
      distinctId: user.id,
      event: 'listing.sold',
      properties: {
        listingId: existing.id,
        userId: user.id,
        brand: existing.brandName,
        region: existing.regionName,
        priceRubles:
          existing.currency === 'RUB' ? Number(existing.price.toString()) : null,
      },
    });
  }

  async softDelete(user: AuthenticatedUser, idOrShortId: string): Promise<void> {
    const existing = await this.findOwnedOrThrow(user, idOrShortId);
    if (existing.deletedAt) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.listing.update({
        where: { id: existing.id },
        data: { deletedAt: new Date(), status: 'ARCHIVED' },
      });
      await this.history.record(
        {
          listingId: existing.id,
          actorId: user.id,
          actorRole: user.role,
          action: 'SOFT_DELETED',
          fromState: { status: existing.status },
          toState: { status: 'ARCHIVED', deletedAt: new Date().toISOString() },
        },
        tx,
      );
    });
    // [track-D-phase4] Удаляем из Meili только если уходит из PUBLISHED
    // (в других статусах документа в индексе и не было).
    if (existing.status === 'PUBLISHED') {
      await this.searchIndex.emitListingChanged(existing.id, 'delete');
    }
  }

  async getByIdPublic(
    idOrShortId: string,
    viewer?: AuthenticatedUser,
  ): Promise<ListingDto> {
    const listing = await this.findByIdOrShortId(idOrShortId);
    if (!listing) throw new NotFoundException('Listing not found');

    const isOwner = viewer?.id === listing.authorId;
    const isStaff = viewer ? STAFF_ROLES.has(viewer.role) : false;
    const isPublic = listing.status === 'PUBLISHED' && !listing.deletedAt;

    if (!isPublic && !isOwner && !isStaff) {
      throw new NotFoundException('Listing not found');
    }

    if (isPublic) {
      await this.prisma.listing.update({
        where: { id: listing.id },
        data: { viewsCount: { increment: 1 } },
      });
      listing.viewsCount += 1;
    }

    return mapListingToDto(listing);
  }

  async listMine(
    user: AuthenticatedUser,
    cursor: string | undefined,
    limit: number,
  ): Promise<{ items: ListingListItem[]; nextCursor: string | null }> {
    const take = this.clampLimit(limit);
    const rows = await this.prisma.listing.findMany({
      where: { authorId: user.id, deletedAt: null },
      include: { photos: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    return this.buildPage(rows, take);
  }

  async listByAuthorPublic(
    authorId: string,
    cursor: string | undefined,
    limit: number,
  ): Promise<{ items: ListingListItem[]; nextCursor: string | null }> {
    const take = this.clampLimit(limit);
    const rows = await this.prisma.listing.findMany({
      where: { authorId, status: 'PUBLISHED', deletedAt: null },
      include: { photos: true },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    return this.buildPage(rows, take);
  }

  // [track-V4] Публичный поиск + фильтры. Free-text идёт через Meilisearch
  // (если он сконфигурирован и доступен); без q — через Prisma. На ошибке
  // Meili делаем graceful fallback в Prisma ILIKE по title, не падаем.
  async listPublic(
    query: ListingFiltersInput,
  ): Promise<{
    items: ListingListItem[];
    page: { nextCursor: string | null; limit: number };
  }> {
    const limit = this.clampPublicLimit(query.limit);
    const hasFreeText = typeof query.q === 'string' && query.q.trim().length > 0;

    if (hasFreeText && this.meili.enabled) {
      try {
        return await this.listPublicViaMeili(query, limit);
      } catch (err) {
        this.logger.warn(
          `Meili search failed, falling back to Prisma: ${(err as Error).message}`,
        );
      }
    }

    return this.listPublicViaPrisma(query, limit);
  }

  private async listPublicViaMeili(
    query: ListingFiltersInput,
    limit: number,
  ): Promise<{
    items: ListingListItem[];
    page: { nextCursor: string | null; limit: number };
  }> {
    const offset = this.decodeMeiliCursor(query.cursor);
    const filter = this.buildMeiliFilter(query);
    const sort = this.buildMeiliSort(query.sort);

    const { ids, totalHits } = await this.meili.searchIds({
      q: query.q,
      filter,
      sort,
      limit,
      offset,
    });

    if (ids.length === 0) {
      return { items: [], page: { nextCursor: null, limit } };
    }

    const rows = await this.prisma.listing.findMany({
      where: {
        id: { in: ids },
        status: 'PUBLISHED',
        deletedAt: null,
      },
      include: { photos: true },
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    const items = ids
      .map((id) => byId.get(id))
      .filter((r): r is ListingWithPhotos => !!r)
      .map(mapListingToListItem);

    const nextOffset = offset + ids.length;
    const hasMore = nextOffset < totalHits;
    return {
      items,
      page: {
        nextCursor: hasMore ? `meili:${nextOffset}` : null,
        limit,
      },
    };
  }

  private async listPublicViaPrisma(
    query: ListingFiltersInput,
    limit: number,
  ): Promise<{
    items: ListingListItem[];
    page: { nextCursor: string | null; limit: number };
  }> {
    const where = this.buildPrismaWhere(query);
    const orderBy = this.buildPrismaOrderBy(query.sort);
    const cursorId = this.decodePrismaCursor(query.cursor);

    const rows = await this.prisma.listing.findMany({
      where,
      include: { photos: true },
      orderBy,
      take: limit + 1,
      ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
    });

    const hasMore = rows.length > limit;
    const slice = hasMore ? rows.slice(0, limit) : rows;
    return {
      items: slice.map(mapListingToListItem),
      page: {
        nextCursor: hasMore ? slice[slice.length - 1]!.id : null,
        limit,
      },
    };
  }

  private buildPrismaWhere(query: ListingFiltersInput): Prisma.ListingWhereInput {
    const where: Prisma.ListingWhereInput = {
      status: 'PUBLISHED',
      deletedAt: null,
    };
    if (query.brandId) where.brandId = query.brandId;
    if (query.modelId) where.modelId = query.modelId;
    if (query.generationId) where.generationId = query.generationId;
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.regionId) where.regionId = query.regionId;
    if (query.cityId) where.cityId = query.cityId;
    if (query.authorId) where.authorId = query.authorId;

    // [track-W12] Без kind — back-compat: все типы (VEHICLE+PART+WHEEL).
    if (query.kind) where.kind = query.kind;
    if (query.partCategorySlug) where.partCategorySlug = query.partCategorySlug;
    if (query.partCondition) where.partCondition = query.partCondition;
    if (query.partOriginality) where.partOriginality = query.partOriginality;
    if (query.partNumber) where.partNumber = query.partNumber;
    if (query.partBrand) {
      where.partBrand = { contains: query.partBrand, mode: 'insensitive' };
    }
    if (query.compatibleBrandId || query.compatibleModelId) {
      const compatWhere: Prisma.ListingPartCompatWhereInput = {};
      if (query.compatibleBrandId) compatWhere.brandId = query.compatibleBrandId;
      if (query.compatibleModelId) compatWhere.modelId = query.compatibleModelId;
      where.partCompat = { some: compatWhere };
    }

    if (query.yearFrom !== undefined || query.yearTo !== undefined) {
      where.year = {
        ...(query.yearFrom !== undefined ? { gte: query.yearFrom } : {}),
        ...(query.yearTo !== undefined ? { lte: query.yearTo } : {}),
      };
    }
    if (query.priceFrom !== undefined || query.priceTo !== undefined) {
      where.price = {
        ...(query.priceFrom !== undefined ? { gte: query.priceFrom } : {}),
        ...(query.priceTo !== undefined ? { lte: query.priceTo } : {}),
      };
    }
    if (query.mileageFrom !== undefined || query.mileageTo !== undefined) {
      where.mileage = {
        ...(query.mileageFrom !== undefined ? { gte: query.mileageFrom } : {}),
        ...(query.mileageTo !== undefined ? { lte: query.mileageTo } : {}),
      };
    }

    if (query.transmission && query.transmission.length > 0) {
      where.transmission = { in: query.transmission };
    }
    if (query.fuelType && query.fuelType.length > 0) {
      where.fuelType = { in: query.fuelType };
    }
    if (query.drive && query.drive.length > 0) {
      where.drive = { in: query.drive };
    }
    if (query.bodyType && query.bodyType.length > 0) {
      where.bodyType = { in: query.bodyType };
    }
    if (query.condition && query.condition.length > 0) {
      where.condition = { in: query.condition };
    }

    if (query.isNegotiable !== undefined) where.isNegotiable = query.isNegotiable;
    if (query.customsCleared !== undefined) where.customsCleared = query.customsCleared;
    if (query.vehicleAccounting?.length) {
      where.vehicleAccounting = { in: query.vehicleAccounting };
    }

    if (query.onlyWithPhoto) {
      where.photos = { some: {} };
    }

    if (typeof query.q === 'string' && query.q.trim().length > 0) {
      const q = query.q.trim();
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
      ];
    }

    return where;
  }

  private buildPrismaOrderBy(
    sort: ListingFiltersInput['sort'],
  ): Prisma.ListingOrderByWithRelationInput[] {
    switch (sort) {
      case 'PRICE_ASC':
        return [{ price: 'asc' }, { id: 'desc' }];
      case 'PRICE_DESC':
        return [{ price: 'desc' }, { id: 'desc' }];
      case 'MILEAGE_ASC':
        return [{ mileage: 'asc' }, { id: 'desc' }];
      case 'YEAR_DESC':
        return [{ year: 'desc' }, { id: 'desc' }];
      case 'RELEVANCE':
      case 'DATE_DESC':
      default:
        return [{ publishedAt: 'desc' }, { id: 'desc' }];
    }
  }

  private buildMeiliFilter(query: ListingFiltersInput): string[] {
    const parts: string[] = [`status = "PUBLISHED"`];
    if (query.brandId) parts.push(`brandId = "${this.escapeMeili(query.brandId)}"`);
    if (query.modelId) parts.push(`modelId = "${this.escapeMeili(query.modelId)}"`);
    if (query.categoryId) parts.push(`categoryId = "${this.escapeMeili(query.categoryId)}"`);
    if (query.regionId) parts.push(`regionId = "${this.escapeMeili(query.regionId)}"`);
    if (query.cityId) parts.push(`cityId = "${this.escapeMeili(query.cityId)}"`);
    if (query.authorId) parts.push(`authorId = "${this.escapeMeili(query.authorId)}"`);
    if (query.yearFrom !== undefined) parts.push(`year >= ${query.yearFrom}`);
    if (query.yearTo !== undefined) parts.push(`year <= ${query.yearTo}`);
    if (query.priceFrom !== undefined) parts.push(`priceAmount >= ${query.priceFrom}`);
    if (query.priceTo !== undefined) parts.push(`priceAmount <= ${query.priceTo}`);
    if (query.bodyType && query.bodyType.length > 0) {
      parts.push(this.meiliInFilter('bodyType', query.bodyType));
    }
    if (query.fuelType && query.fuelType.length > 0) {
      parts.push(this.meiliInFilter('fuelType', query.fuelType));
    }
    if (query.transmission && query.transmission.length > 0) {
      parts.push(this.meiliInFilter('transmission', query.transmission));
    }
    if (query.drive && query.drive.length > 0) {
      parts.push(this.meiliInFilter('driveType', query.drive));
    }
    if (query.kind) parts.push(`kind = "${this.escapeMeili(query.kind)}"`);
    if (query.partCategorySlug) {
      parts.push(`partCategorySlug = "${this.escapeMeili(query.partCategorySlug)}"`);
    }
    if (query.partCondition) {
      parts.push(`partCondition = "${this.escapeMeili(query.partCondition)}"`);
    }
    if (query.partOriginality) {
      parts.push(`partOriginality = "${this.escapeMeili(query.partOriginality)}"`);
    }
    if (query.partNumber) {
      parts.push(`partNumber = "${this.escapeMeili(query.partNumber)}"`);
    }
    if (query.partBrand) {
      parts.push(`partBrand = "${this.escapeMeili(query.partBrand)}"`);
    }
    if (query.compatibleBrandId) {
      parts.push(`compatibleBrandIds = "${this.escapeMeili(query.compatibleBrandId)}"`);
    }
    if (query.compatibleModelId) {
      parts.push(`compatibleModelIds = "${this.escapeMeili(query.compatibleModelId)}"`);
    }
    if (query.vehicleAccounting?.length) {
      parts.push(this.meiliInFilter('vehicleAccounting', query.vehicleAccounting));
    }
    return parts;
  }

  private meiliInFilter(attr: string, values: readonly string[]): string {
    const inner = values.map((v) => `"${this.escapeMeili(v)}"`).join(', ');
    return `${attr} IN [${inner}]`;
  }

  private escapeMeili(value: string): string {
    return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  private buildMeiliSort(sort: ListingFiltersInput['sort']): string[] | undefined {
    switch (sort) {
      case 'PRICE_ASC':
        return ['priceAmount:asc'];
      case 'PRICE_DESC':
        return ['priceAmount:desc'];
      case 'DATE_DESC':
        return ['createdAt:desc'];
      case 'MILEAGE_ASC':
      case 'YEAR_DESC':
      case 'RELEVANCE':
      default:
        return undefined;
    }
  }

  private decodeMeiliCursor(cursor: string | undefined): number {
    if (!cursor) return 0;
    const match = /^meili:(\d+)$/.exec(cursor);
    if (!match) return 0;
    const n = Number.parseInt(match[1]!, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }

  private decodePrismaCursor(cursor: string | undefined): string | undefined {
    if (!cursor) return undefined;
    if (cursor.startsWith('meili:')) return undefined;
    return cursor;
  }

  private clampPublicLimit(limit: number): number {
    if (!Number.isFinite(limit) || limit <= 0) return 20;
    return Math.min(50, Math.max(1, Math.floor(limit)));
  }

  async revealContact(
    idOrShortId: string,
  ): Promise<{
    phone: string;
    phoneFormatted: string;
    source: 'VERIFIED_PHONE' | 'DEALER_PROFILE';
    revealedAt: string;
  }> {
    const listing = await this.findByIdOrShortId(idOrShortId);
    if (!listing || listing.deletedAt || listing.status !== 'PUBLISHED') {
      throw new NotFoundException('Listing not found');
    }

    const dealer = await this.prisma.dealerProfile.findUnique({
      where: { ownerUserId: listing.authorId },
      select: { contactPhone: true, status: true },
    });
    if (dealer && dealer.status === 'ACTIVE' && dealer.contactPhone) {
      const phone = normalizePhoneE164(dealer.contactPhone);
      await this.prisma.listing.update({
        where: { id: listing.id },
        data: { contactsCount: { increment: 1 } },
      });
      return {
        phone,
        phoneFormatted: formatRussianPhone(phone),
        source: 'DEALER_PROFILE',
        revealedAt: new Date().toISOString(),
      };
    }

    // isPrimary верификация не выставляет (всегда false) — фильтр по нему
    // отсекал все реальные номера. Primary, если появится, идёт первым.
    const verified = await this.prisma.verifiedPhone.findFirst({
      where: { userId: listing.authorId },
      orderBy: [{ isPrimary: 'desc' }, { verifiedAt: 'desc' }],
      select: { phone: true },
    });
    if (verified?.phone) {
      const phone = normalizePhoneE164(verified.phone);
      await this.prisma.listing.update({
        where: { id: listing.id },
        data: { contactsCount: { increment: 1 } },
      });
      return {
        phone,
        phoneFormatted: formatRussianPhone(phone),
        source: 'VERIFIED_PHONE',
        revealedAt: new Date().toISOString(),
      };
    }

    // [W7] Fallback для seed-юзеров без VerifiedPhone (qa@avto05.local).
    // В production чужой номер покупателю отдавать нельзя — только 404.
    if (process.env.NODE_ENV === 'production') {
      throw new NotFoundException('Contact phone not found');
    }
    // Не инкрементируем contactsCount — это служебный путь, не реальный reveal.
    const fallback = '+79280000000';
    return {
      phone: fallback,
      phoneFormatted: formatRussianPhone(fallback),
      source: 'VERIFIED_PHONE',
      revealedAt: new Date().toISOString(),
    };
  }

  async getPriceHistory(
    idOrShortId: string,
    viewer?: AuthenticatedUser,
  ): Promise<PriceHistoryItem[]> {
    const listing = await this.findByIdOrShortId(idOrShortId);
    if (!listing || listing.deletedAt) {
      throw new NotFoundException('Listing not found');
    }

    const isOwner = viewer?.id === listing.authorId;
    const isStaff = viewer ? STAFF_ROLES.has(viewer.role) : false;
    const everPublishedStatuses = new Set<typeof listing.status>([
      'PUBLISHED',
      'SOLD',
      'ARCHIVED',
      'EXPIRED',
      'REPORTED',
    ]);
    const publiclyVisible = everPublishedStatuses.has(listing.status);

    if (!publiclyVisible && !isOwner && !isStaff) {
      throw new NotFoundException('Listing not found');
    }

    const rows = await this.prisma.priceHistory.findMany({
      where: { listingId: listing.id },
      orderBy: { changedAt: 'desc' },
      take: 200,
    });

    return rows.map(
      (row): PriceHistoryItem => ({
        price: row.newPrice.toString(),
        currency: row.currency,
        changedAt: row.changedAt.toISOString(),
      }),
    );
  }

  // ---- internal helpers ----

  private async transitionOwned(
    user: AuthenticatedUser,
    idOrShortId: string,
    target: Parameters<typeof assertTransition>[1],
    action: 'ARCHIVED' | 'SOLD' | 'UNARCHIVED',
  ): Promise<void> {
    const existing = await this.findOwnedOrThrow(user, idOrShortId);
    assertTransition(existing.status, target);

    await this.prisma.$transaction(async (tx) => {
      await tx.listing.update({
        where: { id: existing.id },
        data: { status: target },
      });
      await this.history.record(
        {
          listingId: existing.id,
          actorId: user.id,
          actorRole: user.role,
          action,
          fromState: { status: existing.status },
          toState: { status: target },
        },
        tx,
      );
    });

    // [track-D-phase4] Out-of-PUBLISHED → удалить документ из Meili. In-to-
    // PUBLISHED происходит через modeation (вне scope этого трека), там
    // реиндекс должен делаться аналогичным emit'ом. См. Deviations в
    // docs/CHANGELOG-track-D-phase3.md (closure phase-4).
    const wasPublished = existing.status === 'PUBLISHED';
    const isPublished = target === 'PUBLISHED';
    if (wasPublished && !isPublished) {
      await this.searchIndex.emitListingChanged(existing.id, 'delete');
    } else if (!wasPublished && isPublished) {
      await this.searchIndex.emitListingChanged(existing.id, 'upsert');
    }
  }

  private async findOwnedOrThrow(
    user: AuthenticatedUser,
    idOrShortId: string,
  ): Promise<ListingWithPhotos> {
    const listing = await this.findByIdOrShortId(idOrShortId);
    if (!listing || listing.deletedAt) {
      throw new NotFoundException('Listing not found');
    }
    const isOwner = listing.authorId === user.id;
    const isStaff = STAFF_ROLES.has(user.role);
    if (!isOwner && !isStaff) {
      throw new ForbiddenException('You are not allowed to modify this listing');
    }
    return listing;
  }

  private async findByIdOrShortId(
    idOrShortId: string,
  ): Promise<ListingWithPhotos | null> {
    const where: Prisma.ListingWhereInput = isShortId(idOrShortId)
      ? { OR: [{ id: idOrShortId }, { shortId: idOrShortId }] }
      : { id: idOrShortId };

    return this.prisma.listing.findFirst({
      where,
      include: { photos: true, partCompat: true },
    });
  }

  private async allocateShortId(): Promise<string> {
    for (let i = 0; i < SHORT_ID_MAX_TRIES; i++) {
      const candidate = generateShortId(6);
      const taken = await this.prisma.listing.findUnique({
        where: { shortId: candidate },
        select: { id: true },
      });
      if (!taken) return candidate;
    }
    return generateShortId(8);
  }

  private async resolveCatalogRefs(input: CreateListingInput): Promise<{
    categoryId: string;
    brand?: { id: string; name: string };
    model?: { id: string; name: string };
    region: { id: string; name: string };
    city: { id: string; name: string };
  }> {
    const category = await this.prisma.category.findUnique({
      where: { id: input.categoryId },
      select: { id: true },
    });
    if (!category) throw new NotFoundException('Category not found');

    const { regionId, cityId } = requireLocation(input);
    const region = await this.prisma.region.findUnique({
      where: { id: regionId },
      select: { id: true, name: true },
    });
    if (!region) throw new NotFoundException('Region not found');

    const city = await this.prisma.city.findUnique({
      where: { id: cityId },
      select: { id: true, name: true, regionId: true },
    });
    if (!city) throw new NotFoundException('City not found');
    if (city.regionId !== region.id) {
      throw new ConflictException('City does not belong to the given region');
    }

    const out: {
      categoryId: string;
      brand?: { id: string; name: string };
      model?: { id: string; name: string };
      region: { id: string; name: string };
      city: { id: string; name: string };
    } = {
      categoryId: category.id,
      region,
      city: { id: city.id, name: city.name },
    };

    if (input.brandId) {
      const brand = await this.prisma.brand.findUnique({
        where: { id: input.brandId },
        select: { id: true, name: true },
      });
      if (!brand) throw new NotFoundException('Brand not found');
      out.brand = brand;
    }
    if (input.modelId) {
      const model = await this.prisma.model.findUnique({
        where: { id: input.modelId },
        select: { id: true, name: true, brandId: true },
      });
      if (!model) throw new NotFoundException('Model not found');
      if (out.brand && model.brandId !== out.brand.id) {
        throw new ConflictException('Model does not belong to the given brand');
      }
      out.model = { id: model.id, name: model.name };
    }

    if (input.generationId) {
      const generation = await this.prisma.generation.findUnique({
        where: { id: input.generationId },
        select: { modelId: true },
      });
      if (!generation || (out.model && generation.modelId !== out.model.id)) {
        throw new ConflictException('Generation does not belong to the given model');
      }
    }
    if (input.trimId) {
      const trim = await this.prisma.trim.findUnique({
        where: { id: input.trimId },
        select: { generationId: true },
      });
      if (!trim) {
        throw new NotFoundException('Trim not found');
      }
      if (input.generationId && trim.generationId !== input.generationId) {
        throw new ConflictException('Trim does not belong to the given generation');
      }
    }

    return out;
  }

  private async resolveCatalogRefsPartial(input: UpdateListingInput): Promise<{
    brand?: { id: string; name: string };
    model?: { id: string; name: string };
    region?: { id: string; name: string };
    city?: { id: string; name: string };
  }> {
    const out: Awaited<ReturnType<ListingsService['resolveCatalogRefsPartial']>> = {};
    if (input.brandId) {
      const brand = await this.prisma.brand.findUnique({
        where: { id: input.brandId },
        select: { id: true, name: true },
      });
      if (!brand) throw new NotFoundException('Brand not found');
      out.brand = brand;
    }
    if (input.modelId) {
      const model = await this.prisma.model.findUnique({
        where: { id: input.modelId },
        select: { id: true, name: true, brandId: true },
      });
      if (!model) throw new NotFoundException('Model not found');
      if (out.brand && model.brandId !== out.brand.id) {
        throw new ConflictException('Model does not belong to the given brand');
      }
      out.model = { id: model.id, name: model.name };
    }
    if (input.regionId) {
      const region = await this.prisma.region.findUnique({
        where: { id: input.regionId },
        select: { id: true, name: true },
      });
      if (!region) throw new NotFoundException('Region not found');
      out.region = region;
    }
    if (input.cityId) {
      const city = await this.prisma.city.findUnique({
        where: { id: input.cityId },
        select: { id: true, name: true, regionId: true },
      });
      if (!city) throw new NotFoundException('City not found');
      if (out.region && city.regionId !== out.region.id) {
        throw new ConflictException('City does not belong to the given region');
      }
      out.city = { id: city.id, name: city.name };
    }
    return out;
  }

  private applyUpdate(
    data: Prisma.ListingUpdateInput,
    input: UpdateListingInput,
    refs: Awaited<ReturnType<ListingsService['resolveCatalogRefsPartial']>>,
  ): void {
    const direct: (keyof UpdateListingInput)[] = [
      'title',
      'description',
      'price',
      'currency',
      'isNegotiable',
      'isExchange',
      'year',
      'mileage',
      'vin',
      'govPlate',
      'bodyType',
      'fuelType',
      'transmission',
      'drive',
      'enginePower',
      'engineVolume',
      'color',
      'ownersCount',
      'hasPts',
      'ptsType',
      'customsCleared',
      'vehicleAccounting',
      'condition',
      'lat',
      'lng',
    ];
    for (const key of direct) {
      const value = input[key];
      if (value !== undefined) {
        (data as Record<string, unknown>)[key] = value;
      }
    }
    if (input.vehicleAccounting !== undefined) {
      data.customsCleared = !['KG_TPO', 'KG_QUOTA'].includes(input.vehicleAccounting);
    }

    if (input.attributes !== undefined) {
      data.attributes = input.attributes as Prisma.InputJsonValue;
    }

    if (refs.brand) {
      data.brand = { connect: { id: refs.brand.id } };
      data.brandName = refs.brand.name;
    }
    if (refs.model) {
      data.modelRef = { connect: { id: refs.model.id } };
      data.modelName = refs.model.name;
    }
    if (refs.region) {
      data.region = { connect: { id: refs.region.id } };
      data.regionName = refs.region.name;
    }
    if (refs.city) {
      data.city = { connect: { id: refs.city.id } };
      data.cityName = refs.city.name;
    }

    if (input.generationId !== undefined) {
      data.generation = input.generationId
        ? { connect: { id: input.generationId } }
        : { disconnect: true };
    }
    if (input.trimId !== undefined) {
      data.trim = input.trimId ? { connect: { id: input.trimId } } : { disconnect: true };
    }
  }

  private assertReadyForSubmission(listing: Listing & { photos: ListingPhoto[] }): void {
    // [W1] Полная валидация при переходе DRAFT → SUBMITTED. Ответ — 422
    // Problem+JSON с массивом `errors` (path/code/message), который web-форма
    // маппит на field-level ошибки через RHF setError.
    const errors: Array<{ path: string; code: string; message: string }> = [];
    const missing = (field: string, message: string): void => {
      errors.push({ path: field, code: 'required', message });
    };

    if (!listing.title || listing.title.length < 8) {
      errors.push({
        path: 'title',
        code: listing.title ? 'too_short' : 'required',
        message: 'Заголовок минимум 8 символов.',
      });
    }
    if (!listing.description || listing.description.length < 20) {
      errors.push({
        path: 'description',
        code: listing.description ? 'too_short' : 'required',
        message: 'Описание минимум 20 символов.',
      });
    }
    if (!listing.price || Number(listing.price) <= 0) {
      errors.push({ path: 'price', code: 'required', message: 'Укажите цену.' });
    }
    if (!listing.brandId) missing('brandId', 'Выберите марку.');
    if (!listing.modelId) missing('modelId', 'Выберите модель.');
    if (!listing.regionId) missing('regionId', 'Укажите регион.');
    if (!listing.cityId) missing('cityId', 'Укажите город.');
    if (listing.year === null || listing.year === undefined) missing('year', 'Укажите год выпуска.');
    if (listing.mileage === null || listing.mileage === undefined) missing('mileage', 'Укажите пробег.');
    if (!listing.bodyType) missing('bodyType', 'Укажите тип кузова.');
    if (!listing.fuelType) missing('fuelType', 'Укажите тип топлива.');
    if (!listing.transmission) missing('transmission', 'Укажите коробку передач.');
    if (!listing.drive) missing('drive', 'Укажите тип привода.');
    if (!listing.condition) missing('condition', 'Укажите состояние.');
    if (!listing.color) missing('color', 'Укажите цвет.');
    if (listing.photos.length === 0) missing('photos', 'Добавьте минимум одно фото.');

    if (errors.length > 0) {
      throw new HttpException(
        {
          type: 'https://avto05.ru/errors/validation',
          title: 'Validation failed',
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          detail: 'Listing is not ready for submission.',
          errors,
        },
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
  }

  private async requiresPhoneVerification(userId: string): Promise<boolean> {
    const verified = await this.prisma.verifiedPhone.count({
      where: { userId },
    });
    return verified === 0;
  }

  private buildPage(
    rows: ListingWithPhotos[],
    take: number,
  ): { items: ListingListItem[]; nextCursor: string | null } {
    const hasMore = rows.length > take;
    const slice = hasMore ? rows.slice(0, take) : rows;
    return {
      items: slice.map(mapListingToListItem),
      nextCursor: hasMore ? slice[slice.length - 1]!.id : null,
    };
  }

  private clampLimit(limit: number): number {
    if (!Number.isFinite(limit) || limit <= 0) return LIST_PAGE_LIMIT;
    return Math.min(LIST_PAGE_LIMIT_MAX, Math.max(1, Math.floor(limit)));
  }

  private composeTitle(brand: string | null, model: string | null, year?: number | null): string {
    const parts = [brand, model, year].filter((v): v is string | number => {
      return v !== null && v !== undefined && v !== '';
    });
    if (parts.length === 0) return 'Черновик объявления';
    return parts.join(' ');
  }

  private normalizeMoney(value: Prisma.Decimal | string | number): string {
    if (typeof value === 'string') return Number(value).toFixed(2);
    if (typeof value === 'number') return value.toFixed(2);
    return value.toFixed(2);
  }
}
