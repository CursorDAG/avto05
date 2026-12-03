import { Prisma, type Listing, type ListingPhoto } from '@avto05/db';
import type {
  CreateListingRequest as CreateListingRequestSchema,
  ListingFilters as ListingFiltersSchema,
  UpdateListingRequest as UpdateListingRequestSchema,
  ListingPriceHistoryItem as ListingPriceHistoryItemSchema,
  PartListingCreateInput,
} from '@avto05/validators';
import {
  mergePromotions,
  normalizePartNumber,
  toSearchQuery,
  validatePartAttributesAgainstSchema,
} from '@avto05/validators';
import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Redis } from 'ioredis';
import type { z } from 'zod';

import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { NotFound } from '../../common/exceptions/http-problem.js';
import { REDIS } from '../../common/redis/redis.module.js';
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
import { generateShortId } from './short-id.js';
import { assertTransition } from './state-machine.js';

type CreateListingInput = z.infer<typeof CreateListingRequestSchema>;
type UpdateListingInput = z.infer<typeof UpdateListingRequestSchema>;
type PriceHistoryItem = z.infer<typeof ListingPriceHistoryItemSchema>;
type ListingFiltersInput = z.infer<typeof ListingFiltersSchema>;

const STAFF_ROLES = new Set(['MODERATOR', 'ADMIN', 'SUPERADMIN']);

const SHORT_ID_MAX_TRIES = 8;

function normalizeVin(raw: string | null | undefined): string | null {
  const value = raw?.trim().toUpperCase();
  return value ? value : null;
}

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
  if (!input.regionId)
    errors.push({ path: 'regionId', code: 'required', message: 'Укажите регион.' });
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

// [contract-change 2026-12-03] Телефон объявления необязателен: пустое
// значение — это «номер не указан», а не ошибка. Заполненное — приводим к
// E.164; мусор вроде «123» отбиваем 422 с field-level ошибкой, иначе на
// карточке появится кнопка звонка на невалидный номер.
function normalizeContactPhone(raw: string | null | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  const digits = value.replace(/\D/g, '');
  const isRu =
    (digits.length === 11 && (digits.startsWith('7') || digits.startsWith('8'))) ||
    digits.length === 10;
  if (!isRu) {
    throw new HttpException(
      {
        type: 'https://avto05.ru/errors/validation',
        title: 'Validation failed',
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        detail: 'Проверьте контактный телефон.',
        errors: [
          {
            path: 'contactPhone',
            code: 'invalid_phone',
            message: 'Укажите номер в формате +7 (928) 000-00-00 или оставьте пустым.',
          },
        ],
      },
      HttpStatus.UNPROCESSABLE_ENTITY,
    );
  }
  return normalizePhoneE164(value);
}

type PublicListResult = {
  items: ListingListItem[];
  page: { nextCursor: string | null; limit: number };
};

@Injectable()
export class ListingsService {
  private readonly logger = new Logger(ListingsService.name);

  // [perf] Короткий кэш публичной выдачи + склейка одновременных одинаковых
  // запросов. При 100 параллельных сортировках одного фильтра в БД уходит
  // один запрос вместо ста; TTL 5 сек, чтобы новые объявления появлялись
  // без заметной задержки.
  private readonly listCache = new Map<string, { expiresAt: number; value: PublicListResult }>();
  private readonly listInflight = new Map<string, Promise<PublicListResult>>();
  private static readonly LIST_CACHE_TTL_MS = 5_000;
  private static readonly LIST_CACHE_MAX = 300;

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
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async createDraft(user: AuthenticatedUser, input: CreateListingInput): Promise<ListingDto> {
    void this.bustListCache();
    if (input.vehicleAccounting === 'KG_QUOTA' && input.fuelType !== 'ELECTRIC') {
      throw new HttpException(
        {
          type: 'https://avto05.ru/errors/validation',
          title: 'Validation failed',
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          detail: 'Квота доступна только для электромобилей.',
          errors: [
            {
              path: 'fuelType',
              code: 'quota_requires_electric',
              message: 'Для квоты укажите электромобиль.',
            },
          ],
        },
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    const vin = normalizeVin(input.vin);
    await this.assertVinAvailable(vin);
    const contactPhone = normalizeContactPhone(input.contactPhone);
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
          vin,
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
          vehicleAccounting:
            input.vehicleAccounting ?? (input.customsCleared === false ? 'KG_TPO' : 'RU'),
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
          address: input.address ?? null,
          contactPhone,
          attributes: (input.attributes ?? {}) as Prisma.InputJsonValue,
          status: 'DRAFT',
        },
        include: { photos: true, promotions: true },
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

    return mapListingToDto(created, { exposeContactPhone: true });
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
    void this.bustListCache();
    const category = await this.prisma.category.findUnique({
      where: { slug: input.partCategorySlug },
      select: { id: true, slug: true, attributesSchema: true },
    });
    if (!category || !category.slug.startsWith('parts/')) {
      throw new NotFoundException(`Parts category not found: ${input.partCategorySlug}`);
    }

    // condition/originality/partNumber/partBrand — top-level колонки Listing,
    // но attributesSchema категории исторически требует их же внутри attributes.
    // Мержим перед валидацией, иначе форма создания запчасти не проходит
    // («condition is required»), хотя пользователь заполнил состояние.
    const suppliedAttributes: Record<string, unknown> = {
      ...(input.attributes ?? {}),
      condition: input.partCondition,
      ...(input.partOriginality ? { originality: input.partOriginality } : {}),
      ...(input.partNumber ? { partNumber: input.partNumber } : {}),
      ...(input.partBrand ? { partBrand: input.partBrand } : {}),
    };
    const attrResult = validatePartAttributesAgainstSchema(
      suppliedAttributes,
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

    const compatRows = await this.resolvePartCompatibility(input.compatibleVehicles);
    const contactPhone = normalizeContactPhone(input.contactPhone);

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
          vehicleAccounting:
            input.vehicleAccounting ?? (input.customsCleared === false ? 'KG_TPO' : 'RU'),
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
          address: input.address ?? null,
          // [contract-change 2026-12-03] Запчасти тоже могут быть без телефона.
          contactPhone,
          attributes: attrResult.data as Prisma.InputJsonValue,
          status: 'DRAFT',
          kind: input.kind,
          partCondition: input.partCondition,
          partOriginality: input.partOriginality ?? null,
          partNumber: input.partNumber ?? null,
          partBrand: input.partBrand ?? null,
          partCategorySlug: category.slug,
        },
        include: { photos: true, promotions: true },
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

    return mapListingToDto(created, { exposeContactPhone: true });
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
      new Set(entries.map((e) => e.modelId).filter((v): v is string => typeof v === 'string')),
    );
    const generationIds = Array.from(
      new Set(entries.map((e) => e.generationId).filter((v): v is string => typeof v === 'string')),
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
          throw new NotFoundException(`Generation not found: ${entry.generationId}`);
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
    void this.bustListCache();
    const existing = await this.findOwnedOrThrow(user, idOrShortId);
    const nextVehicleAccounting = input.vehicleAccounting ?? existing.vehicleAccounting;
    if (
      nextVehicleAccounting === 'KG_QUOTA' &&
      (input.fuelType ?? existing.fuelType) !== 'ELECTRIC'
    ) {
      throw new HttpException(
        {
          type: 'https://avto05.ru/errors/validation',
          title: 'Validation failed',
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          detail: 'Квота доступна только для электромобилей.',
          errors: [
            {
              path: 'fuelType',
              code: 'quota_requires_electric',
              message: 'Для квоты укажите электромобиль.',
            },
          ],
        },
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    const vin = input.vin !== undefined ? normalizeVin(input.vin) : undefined;
    if (vin) await this.assertVinAvailable(vin, existing.id);
    // Нормализуем телефон до транзакции: на невалидный номер отвечаем 422, не
    // начиная запись. undefined — поле не трогали, null — продавец стёр номер.
    const contactPhone =
      input.contactPhone !== undefined ? normalizeContactPhone(input.contactPhone) : undefined;
    const normalizedInput: UpdateListingInput = {
      ...input,
      ...(input.vin !== undefined ? { vin: vin ?? '' } : {}),
      ...(contactPhone !== undefined ? { contactPhone } : {}),
    };
    const refs = await this.resolveCatalogRefsPartial(normalizedInput);

    const priceChanged =
      input.price !== undefined &&
      this.normalizeMoney(input.price) !== this.normalizeMoney(existing.price);

    const currencyChanged = input.currency !== undefined && input.currency !== existing.currency;

    const indexedChanged = hasIndexedFieldChange(input);

    const updated = await this.prisma.$transaction(async (tx) => {
      const data: Prisma.ListingUpdateInput = {};

      this.applyUpdate(data, normalizedInput, refs);

      const next = await tx.listing.update({
        where: { id: existing.id },
        data,
        include: { photos: true, promotions: true },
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

    return mapListingToDto(updated, { exposeContactPhone: true });
  }

  async submit(
    user: AuthenticatedUser,
    idOrShortId: string,
  ): Promise<{
    id: string;
    status: 'SUBMITTED' | 'PUBLISHED';
    requiresPhoneVerification: boolean;
  }> {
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
      // [contract-change 2026-12-03] Телефон при публикации больше не требуется:
      // объявление выходит и без него, контакт — через чат. Поле оставлено в
      // ответе для обратной совместимости клиентов и всегда false.
      requiresPhoneVerification: false,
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
        priceRubles: existing.currency === 'RUB' ? Number(existing.price.toString()) : null,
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

  async getByIdPublic(idOrShortId: string, viewer?: AuthenticatedUser): Promise<ListingDto> {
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

    return mapListingToDto(listing, {
      contactPhoneVerified: await this.isContactPhoneVerified(listing),
      // Владельцу и модератору номер нужен в форме редактирования; покупателю
      // он уходит только через contact-reveal.
      exposeContactPhone: isOwner || isStaff,
    });
  }

  /** Применяет бонусный ТОП/Срочно к объявлению, списывая один кредит. */
  async applyPromotionCredit(
    user: AuthenticatedUser,
    idOrShortId: string,
    type: 'TOP' | 'URGENT',
  ): Promise<ListingDto> {
    const listing = await this.findByIdOrShortId(idOrShortId);
    if (!listing) throw new NotFoundException('Listing not found');
    if (listing.authorId !== user.id) throw new ForbiddenException('Не ваше объявление');
    if (listing.status !== 'PUBLISHED' || listing.deletedAt) {
      throw new ConflictException('Продвигать можно только опубликованное объявление');
    }

    const now = new Date();
    const durationDays = type === 'TOP' ? 7 : 3;
    const effectUntil = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      // Блокировка строки листинга сериализует параллельные применения разных
      // типов: иначе read-modify-write по ListingPromotion мог потерять одно
      // продвижение (и списать за него кредит).
      await tx.$queryRaw`SELECT "id" FROM "Listing" WHERE "id" = ${listing.id} FOR UPDATE`;

      const credit = await tx.promotionCredit.findFirst({
        where: {
          userId: user.id,
          type,
          quantity: { gt: 0 },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });
      if (!credit) {
        throw new ConflictException({
          statusCode: 409,
          code: 'no_credits',
          message: 'Нет доступных бонусов этого типа',
        });
      }
      // Условный decrement защищает от двойного списания при параллельных кликах.
      const consumed = await tx.promotionCredit.updateMany({
        where: { id: credit.id, quantity: { gt: 0 } },
        data: { quantity: { decrement: 1 } },
      });
      if (consumed.count === 0) {
        throw new ConflictException({
          statusCode: 409,
          code: 'no_credits',
          message: 'Бонус уже использован',
        });
      }

      // [contract-change 2026-10-31] Продвижения независимы: применение TOP не
      // отменяет активный URGENT и наоборот. mergePromotions сам отбрасывает
      // истёкшие записи и продлевает срок при повторе того же типа.
      const current = await tx.listingPromotion.findMany({
        where: { listingId: listing.id },
        select: { type: true, until: true },
      });
      const merged = mergePromotions(current, { type, until: effectUntil }, now);
      await tx.listingPromotion.deleteMany({ where: { listingId: listing.id } });
      if (merged.length > 0) {
        await tx.listingPromotion.createMany({
          data: merged.map((promotion) => ({
            listingId: listing.id,
            type: promotion.type,
            until: promotion.until,
            // @updatedAt задаётся клиентом Prisma; в createMany передаём явно,
            // чтобы поведение не зависело от версии клиента.
            updatedAt: now,
          })),
        });
      }
    });

    // Перечитываем с photos+promotions, чтобы DTO содержал итоговый набор
    // продвижений (а не только что применённый тип).
    const updated = await this.findByIdOrShortId(listing.id);
    if (!updated) throw new NotFoundException('Listing not found');

    void this.bustListCache();
    await this.searchIndex.emitListingChanged(updated.id, 'upsert');
    return mapListingToDto(updated, { exposeContactPhone: true });
  }

  async listMine(
    user: AuthenticatedUser,
    cursor: string | undefined,
    limit: number,
  ): Promise<{ items: ListingListItem[]; nextCursor: string | null }> {
    const take = this.clampLimit(limit);
    const rows = await this.prisma.listing.findMany({
      where: { authorId: user.id, deletedAt: null },
      include: { photos: true, promotions: true },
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
      include: { photos: true, promotions: true },
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    return this.buildPage(rows, take);
  }

  // [track-V4] Публичный поиск + фильтры. Free-text идёт через Meilisearch
  // (если он сконфигурирован и доступен); без q — через Prisma. На ошибке
  // Meili делаем graceful fallback в Prisma ILIKE по title, не падаем.
  async listPublic(query: ListingFiltersInput): Promise<PublicListResult> {
    const limit = this.clampPublicLimit(query.limit);
    const key = this.listCacheKey(query, limit);

    const cached = this.listCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const inflight = this.listInflight.get(key);
    if (inflight) return inflight;

    const request = (async (): Promise<PublicListResult> => {
      const remote = await this.readRemoteList(key);
      if (remote) {
        this.listCache.set(key, {
          expiresAt: Date.now() + ListingsService.LIST_CACHE_TTL_MS,
          value: remote,
        });
        return remote;
      }
      const value = await this.loadPublic(query, limit);
      await this.writeRemoteList(key, value);
      if (this.listCache.size >= ListingsService.LIST_CACHE_MAX) {
        const oldest = this.listCache.keys().next().value;
        if (oldest) this.listCache.delete(oldest);
      }
      this.listCache.set(key, {
        expiresAt: Date.now() + ListingsService.LIST_CACHE_TTL_MS,
        value,
      });
      return value;
    })().finally(() => this.listInflight.delete(key));

    this.listInflight.set(key, request);
    return request;
  }

  private listCacheKey(query: ListingFiltersInput, limit: number): string {
    const entries = Object.entries(query)
      .filter(([, value]) => value !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return JSON.stringify([limit, entries]);
  }

  private async readRemoteList(key: string): Promise<PublicListResult | null> {
    try {
      const version = (await this.redis.get('listings:list:ver')) ?? '0';
      const raw = await this.redis.get(`listings:list:${version}:${key}`);
      if (!raw) return null;
      return JSON.parse(raw) as PublicListResult;
    } catch (err) {
      this.logger.warn(`Redis list cache read failed: ${(err as Error).message}`);
      return null;
    }
  }

  private async writeRemoteList(key: string, value: PublicListResult): Promise<void> {
    try {
      const version = (await this.redis.get('listings:list:ver')) ?? '0';
      await this.redis.set(`listings:list:${version}:${key}`, JSON.stringify(value), 'EX', 10);
    } catch (err) {
      this.logger.warn(`Redis list cache write failed: ${(err as Error).message}`);
    }
  }

  /** Сбрасывает L1 и поднимает версию ключей в Redis — старые истекут сами. */
  private async bustListCache(): Promise<void> {
    this.listCache.clear();
    try {
      await this.redis.incr('listings:list:ver');
    } catch (err) {
      this.logger.warn(`Redis list cache bust failed: ${(err as Error).message}`);
    }
  }

  private async loadPublic(query: ListingFiltersInput, limit: number): Promise<PublicListResult> {
    const hasFreeText = typeof query.q === 'string' && query.q.trim().length > 0;
    // Новые автомобильные фильтры пока не входят в Meili-документ (его
    // переиндексация — отдельный шаг), поэтому для них идём через Prisma.
    const hasPrismaOnlyFilters = Boolean(
      query.generationId ||
      query.engineVolumeFrom !== undefined ||
      query.engineVolumeTo !== undefined ||
      query.enginePowerFrom !== undefined ||
      query.enginePowerTo !== undefined ||
      query.sort === 'POWER_DESC' ||
      query.sort === 'MILEAGE_ASC' ||
      query.sort === 'YEAR_DESC',
    );

    if (hasFreeText && this.meili.enabled && !hasPrismaOnlyFilters) {
      try {
        return await this.listPublicViaMeili(query, limit);
      } catch (err) {
        this.logger.warn(`Meili search failed, falling back to Prisma: ${(err as Error).message}`);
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
      include: { photos: { orderBy: { sortOrder: 'asc' }, take: 1 }, promotions: true },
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
      include: { photos: { orderBy: { sortOrder: 'asc' }, take: 1 }, promotions: true },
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
    if (query.q && query.q.trim()) {
      const q = query.q.trim();
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { brandName: { contains: q, mode: 'insensitive' } },
        { modelName: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
      ];
    }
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
    if (query.engineVolumeFrom !== undefined || query.engineVolumeTo !== undefined) {
      where.engineVolume = {
        ...(query.engineVolumeFrom !== undefined ? { gte: query.engineVolumeFrom } : {}),
        ...(query.engineVolumeTo !== undefined ? { lte: query.engineVolumeTo } : {}),
      };
    }
    if (query.enginePowerFrom !== undefined || query.enginePowerTo !== undefined) {
      where.enginePower = {
        ...(query.enginePowerFrom !== undefined ? { gte: query.enginePowerFrom } : {}),
        ...(query.enginePowerTo !== undefined ? { lte: query.enginePowerTo } : {}),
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
      // [smart-search] Fallback без Meilisearch обязан вести себя так же, как
      // индекс: ищем и по исходному запросу, и по латинской транслитерации
      // («веста» → «vesta»), и не только в title/description, но и в
      // brandName/modelName — иначе «лада веста» не найдёт «LADA Vesta».
      const raw = query.q.trim();
      const latin = toSearchQuery(raw);
      const terms = Array.from(new Set([raw, latin].filter((t) => t.length > 0)));
      const clauses: Prisma.ListingWhereInput[] = terms.flatMap((term) => [
        { title: { contains: term, mode: 'insensitive' as const } },
        { description: { contains: term, mode: 'insensitive' as const } },
        { brandName: { contains: term, mode: 'insensitive' as const } },
        { modelName: { contains: term, mode: 'insensitive' as const } },
      ]);
      // Артикул хранится нормализованным (04465-33450 → 0446533450), поэтому
      // поиск по строке с дефисами/пробелами должен искать и по этой форме.
      const partNumber = normalizePartNumber(raw);
      if (/\d/.test(raw) && /^[A-Z0-9]{1,40}$/.test(partNumber)) {
        clauses.push({ partNumber: { contains: partNumber, mode: 'insensitive' } });
      }
      where.OR = clauses;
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
      case 'POWER_DESC':
        return [{ enginePower: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }];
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

  async revealContact(idOrShortId: string): Promise<{
    phone: string;
    phoneFormatted: string;
    source: 'LISTING_PHONE' | 'VERIFIED_PHONE' | 'DEALER_PROFILE';
    verified: boolean;
    revealedAt: string;
  }> {
    const listing = await this.findByIdOrShortId(idOrShortId);
    if (!listing || listing.deletedAt || listing.status !== 'PUBLISHED') {
      throw new NotFoundException('Listing not found');
    }

    // [contract-change 2026-12-03] Приоритет — номер, который продавец указал
    // именно в этом объявлении. Он может быть неподтверждённым: тогда отдаём
    // его с verified=false, а карточка показывает предупреждение.
    if (listing.contactPhone) {
      const phone = normalizePhoneE164(listing.contactPhone);
      const verified = await this.isContactPhoneVerified(listing);
      await this.prisma.listing.update({
        where: { id: listing.id },
        data: { contactsCount: { increment: 1 } },
      });
      return {
        phone,
        phoneFormatted: formatRussianPhone(phone),
        source: verified ? 'VERIFIED_PHONE' : 'LISTING_PHONE',
        verified,
        revealedAt: new Date().toISOString(),
      };
    }

    // Дилер без номера в объявлении: контакт компании верифицирован при
    // создании DealerProfile, поэтому считаем его подтверждённым.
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
        verified: true,
        revealedAt: new Date().toISOString(),
      };
    }

    // Номера нет вовсе — карточка в этом случае показывает только чат.
    throw NotFound('У объявления не указан телефон.', { code: 'contact_phone_missing' });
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
    void this.bustListCache();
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

  private async findByIdOrShortId(idOrShortId: string): Promise<ListingWithPhotos | null> {
    // Ищем по обоим полям всегда: исторические shortId могут содержать
    // символы вне алфавита генератора (например, L), и isShortId их отвергал.
    const where: Prisma.ListingWhereInput = {
      OR: [{ id: idOrShortId }, { shortId: idOrShortId }],
    };

    return this.prisma.listing.findFirst({
      where,
      include: {
        photos: true,
        promotions: true,
        partCompat: true,
        generation: { select: { name: true } },
      },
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
      'address',
      // [contract-change 2026-12-03] Приходит уже нормализованным в E.164
      // (normalizeContactPhone вызван до транзакции); null = «номера нет».
      'contactPhone',
    ];
    for (const key of direct) {
      const value = input[key];
      if (value !== undefined) {
        (data as Record<string, unknown>)[key] = value;
      }
    }
    if (input.vin !== undefined) {
      data.vin = normalizeVin(input.vin);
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

  private async assertVinAvailable(vin: string | null, excludeId?: string): Promise<void> {
    if (!vin) return;
    const duplicate = await this.prisma.listing.findFirst({
      where: {
        vin,
        deletedAt: null,
        status: { notIn: ['ARCHIVED', 'SOLD', 'EXPIRED', 'REJECTED'] },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { shortId: true },
    });
    if (duplicate) {
      throw new HttpException(
        {
          type: 'https://avto05.ru/errors/duplicate-vin',
          title: 'Объявление с таким VIN уже существует',
          status: HttpStatus.CONFLICT,
          code: 'duplicate_vin',
          detail:
            'Автомобиль с этим VIN уже размещён на сайте. Если это ваше объявление — откройте его в личном кабинете.',
          duplicateShortId: duplicate.shortId,
        },
        HttpStatus.CONFLICT,
      );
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
    if (listing.year === null || listing.year === undefined)
      missing('year', 'Укажите год выпуска.');
    if (listing.mileage === null || listing.mileage === undefined)
      missing('mileage', 'Укажите пробег.');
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

  /**
   * [contract-change 2026-12-03] Подтверждён ли телефон, указанный в объявлении.
   * Считаем в момент чтения, а не храним флагом: номер можно подтвердить уже
   * после публикации, и плашка «не подтверждён» должна исчезнуть сама.
   */
  private async isContactPhoneVerified(
    listing: Pick<Listing, 'authorId' | 'contactPhone'>,
  ): Promise<boolean> {
    if (!listing.contactPhone) return false;
    const count = await this.prisma.verifiedPhone.count({
      where: { userId: listing.authorId, phone: listing.contactPhone },
    });
    return count > 0;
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
