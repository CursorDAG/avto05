// Mock-сервер Avto05.ru — реальные данные (РФ авто, Дагестан, реалистичные цены).

import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { ROUTES, openApiDocument, ProblemJson } from '@avto05/validators';
import {
  REGIONS,
  CITIES,
  BRANDS,
  LISTINGS,
  PARTS,
  type ListingData,
  type PartListingData,
} from './data.js';

const PORT = Number(process.env.MOCK_PORT ?? 4001);
const HOST = process.env.MOCK_HOST ?? '0.0.0.0';
const API_PREFIX = '/v1';

function toFastifyPath(openapiPath: string): string {
  return openapiPath.replace(/\{(\w+)\}/g, ':$1');
}

function problem(status: number, title: string, detail?: string, errors?: unknown) {
  const payload: z.infer<typeof ProblemJson> = {
    type: `https://avto05.ru/errors/${title.toLowerCase().replace(/\s+/g, '-')}`,
    title,
    status,
    ...(detail ? { detail } : {}),
    ...(Array.isArray(errors)
      ? { errors: errors as Array<{ path: string; code: string; message: string }> }
      : {}),
  };
  return payload;
}

function flattenZodErrors(err: z.ZodError): Array<{ path: string; code: string; message: string }> {
  return err.issues.map((i) => ({ path: i.path.join('.'), code: i.code, message: i.message }));
}

// --- Helpers ---

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function rand<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)] as T;
}

const PROMOTION_TYPES = ['BOOST', 'HIGHLIGHT', 'TOP', 'PREMIUM', 'URGENT'] as const;

/** Активные продвижения: иногда два независимых типа одновременно. */
function randomPromotions(): Array<{ type: (typeof PROMOTION_TYPES)[number]; until: string }> {
  if (Math.random() > 0.35) return [];
  const count = Math.random() > 0.7 ? 2 : 1;
  const types = [...PROMOTION_TYPES].sort(() => Math.random() - 0.5).slice(0, count);
  const now = Date.now();
  return types.map((type) => ({
    type,
    until: new Date(now + randInt(1, 7) * 24 * 60 * 60 * 1000).toISOString(),
  }));
}

function listingToDto(l: ListingData & { partBrand?: string }, kind: string = 'VEHICLE') {
  const photos = Array.from({ length: randInt(3, 8) }, (_, i) => ({
    id: nanoid(20),
    url: `https://picsum.photos/seed/${nanoid(12)}/1200/800`,
    thumbUrl: `https://picsum.photos/seed/${nanoid(12)}/400/267`,
    width: 1200,
    height: 800,
    sortOrder: i,
    blurredPlateUrl: null,
  }));
  return {
    id: l.id,
    shortId: l.shortId,
    title: l.title,
    description: l.description,
    price: String(l.price),
    currency: 'RUB',
    isNegotiable: Math.random() > 0.7,
    isExchange: Math.random() > 0.8,
    year: kind === 'VEHICLE' ? l.year : undefined,
    mileage: kind === 'VEHICLE' ? l.mileage : undefined,
    vin: Math.random() > 0.5 ? 'XTA' + nanoid(14).toUpperCase() : undefined,
    bodyType: kind === 'VEHICLE' ? l.bodyType : undefined,
    fuelType: kind === 'VEHICLE' ? l.fuelType : undefined,
    transmission: kind === 'VEHICLE' ? l.transmission : undefined,
    drive: kind === 'VEHICLE' ? l.drive : undefined,
    color: kind === 'VEHICLE' ? l.color : undefined,
    ownersCount: kind === 'VEHICLE' ? (Math.random() > 0.5 ? randInt(1, 4) : undefined) : undefined,
    hasPts: kind === 'VEHICLE',
    ptsType:
      kind === 'VEHICLE' ? ['ORIGINAL', 'DUPLICATE', 'ELECTRONIC'][randInt(0, 2)] : undefined,
    customsCleared: kind === 'VEHICLE',
    brandName: kind === 'VEHICLE' ? l.brand.name : l.partBrand || undefined,
    modelName: kind === 'VEHICLE' ? l.model.name : undefined,
    regionName: l.region.name,
    cityName: l.city.name,
    status: 'PUBLISHED',
    publishedAt: l.publishedAt.toISOString(),
    viewsCount: randInt(10, 5000),
    favoritesCount: randInt(0, 100),
    contactsCount: randInt(0, 50),
    promotions: randomPromotions(),
    photos,
    cover: photos[0],
    createdAt: l.publishedAt.toISOString(),
    updatedAt: l.publishedAt.toISOString(),
    authorId: nanoid(20),
    regionId: l.region.id,
    cityId: l.city.id,
    kind,
  };
}

function paginate<T>(
  items: T[],
  cursor?: string,
  limit: number = 20,
): { items: T[]; nextCursor: string | null } {
  let slice = items;
  if (cursor) {
    const idx = items.findIndex((i) => (i as any).id === cursor);
    if (idx !== -1) slice = items.slice(idx + 1);
  }
  const pageItems = slice.slice(0, limit);
  return {
    items: pageItems,
    nextCursor: pageItems.length > 0 ? (pageItems[pageItems.length - 1] as any).id : null,
  };
}

// --- Handlers ---

function stubAuthLogin(_req: FastifyRequest, reply: FastifyReply) {
  return reply.code(200).send({ accessToken: 'mock', refreshToken: 'mock', expiresIn: 3600 });
}

function stubAuthRefresh(_req: FastifyRequest, reply: FastifyReply) {
  return reply
    .code(200)
    .send({ accessToken: 'mock-refreshed', refreshToken: 'mock-new', expiresIn: 3600 });
}

function stubAuthMe(_req: FastifyRequest, reply: FastifyReply) {
  return reply.code(200).send({
    id: nanoid(20),
    email: 'demo@avto05.ru',
    phone: '+79280000000',
    displayName: 'Александр',
    role: 'USER',
    status: 'ACTIVE',
  });
}

function getCatalogBrands(_req: FastifyRequest, reply: FastifyReply) {
  return reply.code(200).send({
    items: BRANDS.map((b) => ({
      id: nanoid(20),
      slug: b.slug,
      name: b.name,
      logoUrl: null,
      popular: b.popular,
      sortOrder: b.sortOrder,
    })),
  });
}

function getCatalogBrandsPopular(_req: FastifyRequest, reply: FastifyReply) {
  const limit = parseInt((_req.query as any).limit) || 12;
  return reply.code(200).send({
    items: BRANDS.slice(0, limit).map((b) => ({
      id: nanoid(20),
      slug: b.slug,
      name: b.name,
      logoUrl: null,
      listingCount: randInt(100, 5000),
    })),
  });
}

function getCatalogBrandsModels(_req: FastifyRequest, reply: FastifyReply) {
  return reply.code(200).send({ items: [] });
}

function getCatalogCategories(_req: FastifyRequest, reply: FastifyReply) {
  return reply.code(200).send({
    items: [
      {
        id: nanoid(20),
        parentId: null,
        slug: 'new-cars',
        name: 'Новые автомобили',
        iconUrl: null,
        isActive: true,
        sortOrder: 1,
      },
      {
        id: nanoid(20),
        parentId: null,
        slug: 'used-cars',
        name: 'Автомобили с пробегом',
        iconUrl: null,
        isActive: true,
        sortOrder: 2,
      },
      {
        id: nanoid(20),
        parentId: null,
        slug: 'parts',
        name: 'Запчасти',
        iconUrl: null,
        isActive: true,
        sortOrder: 3,
      },
    ],
  });
}

function getCategories(_req: FastifyRequest, reply: FastifyReply) {
  return reply.code(200).send({
    items: [
      {
        id: nanoid(20),
        parentId: null,
        slug: 'cars',
        name: 'Автомобили',
        iconUrl: null,
        isActive: true,
        sortOrder: 1,
        children: [
          {
            id: nanoid(20),
            parentId: null,
            slug: 'new-cars',
            name: 'Новые',
            iconUrl: null,
            isActive: true,
            sortOrder: 1,
            children: [],
          },
          {
            id: nanoid(20),
            parentId: null,
            slug: 'used-cars',
            name: 'С пробегом',
            iconUrl: null,
            isActive: true,
            sortOrder: 2,
            children: [],
          },
        ],
      },
      {
        id: nanoid(20),
        parentId: null,
        slug: 'parts',
        name: 'Запчасти',
        iconUrl: null,
        isActive: true,
        sortOrder: 2,
        children: [
          {
            id: nanoid(20),
            parentId: null,
            slug: 'parts/engine',
            name: 'Двигатель',
            iconUrl: null,
            isActive: true,
            sortOrder: 1,
            children: [],
          },
          {
            id: nanoid(20),
            parentId: null,
            slug: 'parts/transmission',
            name: 'Трансмиссия',
            iconUrl: null,
            isActive: true,
            sortOrder: 2,
            children: [],
          },
          {
            id: nanoid(20),
            parentId: null,
            slug: 'parts/suspension',
            name: 'Подвеска',
            iconUrl: null,
            isActive: true,
            sortOrder: 3,
            children: [],
          },
          {
            id: nanoid(20),
            parentId: null,
            slug: 'parts/brakes',
            name: 'Тормоза',
            iconUrl: null,
            isActive: true,
            sortOrder: 4,
            children: [],
          },
          {
            id: nanoid(20),
            parentId: null,
            slug: 'parts/body',
            name: 'Кузов',
            iconUrl: null,
            isActive: true,
            sortOrder: 5,
            children: [],
          },
        ],
      },
    ],
  });
}

function getCatalogRegions(_req: FastifyRequest, reply: FastifyReply) {
  return reply.code(200).send({ items: REGIONS });
}

function getCatalogCities(_req: FastifyRequest, reply: FastifyReply) {
  const regionId = (_req.params as any).id;
  return reply.code(200).send({ items: CITIES.filter((c) => c.regionId === regionId) });
}

function getCitiesPopular(_req: FastifyRequest, reply: FastifyReply) {
  const limit = parseInt((_req.query as any).limit as string) || 12;
  return reply.code(200).send({
    items: CITIES.slice(0, limit).map((c) => ({
      id: c.id,
      name: c.name,
      regionId: c.regionId,
      regionName: c.regionName,
      regionIso: c.regionIso,
      listingCount: randInt(5, 200),
    })),
  });
}

function getCategoryCounts(_req: FastifyRequest, reply: FastifyReply) {
  return reply.code(200).send({
    items: [
      { id: nanoid(20), slug: 'new-cars', name: 'Новые автомобили', listingCount: 4 },
      { id: nanoid(20), slug: 'used-cars', name: 'Автомобили с пробегом', listingCount: 127 },
      { id: nanoid(20), slug: 'parts', name: 'Запчасти', listingCount: 34 },
    ],
  });
}

function getListings(_req: FastifyRequest, reply: FastifyReply) {
  const query = _req.query as any;
  const limit = parseInt(query.limit) || 20;
  const cursor = query.cursor || undefined;
  const kind = query.kind || 'VEHICLE';

  if (kind === 'PART') {
    const filtered = PARTS.filter((p) => {
      if (query.q) {
        const q = query.q.toLowerCase();
        if (!p.title.toLowerCase().includes(q)) return false;
      }
      if (query.cityId && p.city.id !== query.cityId) return false;
      return true;
    });
    const sorted = filtered.sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
    const dtoItems = sorted.map((p: PartListingData) => listingToDto(p as any, 'PART'));
    const paginated = paginate(dtoItems, cursor, limit);
    return reply
      .code(200)
      .send({ items: paginated.items, page: { nextCursor: paginated.nextCursor, limit } });
  }

  const filtered = LISTINGS.filter((l) => {
    if (query.q) {
      const q = query.q.toLowerCase();
      if (!l.title.toLowerCase().includes(q)) return false;
    }
    if (query.yearFrom && l.year < query.yearFrom) return false;
    if (query.yearTo && l.year > query.yearTo) return false;
    if (query.priceFrom && l.price < query.priceFrom) return false;
    if (query.priceTo && l.price > query.priceTo) return false;
    if (query.bodyType && l.bodyType !== query.bodyType) return false;
    if (query.fuelType && l.fuelType !== query.fuelType) return false;
    if (query.transmission && l.transmission !== query.transmission) return false;
    if (query.cityId && l.city.id !== query.cityId) return false;
    return true;
  });
  const sorted = filtered.sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
  const paginated = paginate(
    sorted.map((l) => listingToDto(l, 'VEHICLE')),
    cursor,
    limit,
  );
  return reply
    .code(200)
    .send({ items: paginated.items, page: { nextCursor: paginated.nextCursor, limit } });
}

function getListingById(_req: FastifyRequest, reply: FastifyReply) {
  const id = (_req.params as any).id;
  const listing = LISTINGS.find((l) => l.id === id || l.shortId === id);
  if (!listing) {
    const fallback = LISTINGS[randInt(0, LISTINGS.length - 1)]!;
    return reply.code(200).send(listingToDto(fallback));
  }
  return reply.code(200).send(listingToDto(listing));
}

function getListingSimilar(_req: FastifyRequest, reply: FastifyReply) {
  const id = (_req.params as any).id;
  const listing = LISTINGS.find((l) => l.id === id || l.shortId === id);
  if (!listing) return reply.code(404).send(problem(404, 'Not found', 'Listing not found'));
  const similar = LISTINGS.filter(
    (l) =>
      l.id !== listing.id &&
      (l.brand.name === listing.brand.name || l.bodyType === listing.bodyType),
  ).slice(0, 8);
  return reply.code(200).send({
    items: similar.map((l) => listingToDto(l)),
    page: { nextCursor: null, limit: 8 },
    cached: false,
    generatedAt: new Date().toISOString(),
  });
}

function getPriceHistory(_req: FastifyRequest, reply: FastifyReply) {
  return reply.code(200).send({
    items: [
      { price: '1800000', currency: 'RUB', changedAt: '2025-01-15T10:00:00.000Z' },
      { price: '1650000', currency: 'RUB', changedAt: '2025-06-01T10:00:00.000Z' },
      { price: '1550000', currency: 'RUB', changedAt: '2025-12-01T10:00:00.000Z' },
    ],
  });
}

function getSuggest(_req: FastifyRequest, reply: FastifyReply) {
  const q = ((_req.query as any).q || '').toLowerCase();
  const results: Array<{ type: string; id: string; label: string; secondaryLabel: string | null }> =
    [];
  for (const b of BRANDS) {
    if (b.name.toLowerCase().includes(q) && results.length < 5)
      results.push({ type: 'BRAND', id: nanoid(20), label: b.name, secondaryLabel: null });
  }
  for (const c of CITIES) {
    if (c.name.toLowerCase().includes(q) && results.length < 5)
      results.push({ type: 'CITY', id: c.id, label: c.name, secondaryLabel: c.regionName });
  }
  return reply.code(200).send({ items: results });
}

const SELLER_NAMES = [
  'Александр Магомедов',
  'Магомед Алиев',
  'Руслан Курбанов',
  'Ильяс Нурмагомедов',
  'Абдулазиз Шахбанов',
  'Марат Гаджиев',
  'Тимур Исаев',
];

function getUserProfile(_req: FastifyRequest, reply: FastifyReply) {
  const name = rand(SELLER_NAMES);
  const city = rand(CITIES);
  const five = randInt(10, 60),
    four = randInt(3, 25),
    three = randInt(0, 8),
    two = randInt(0, 3),
    one = randInt(0, 2);
  const count = five + four + three + two + one;
  const avg = count > 0 ? (5 * five + 4 * four + 3 * three + 2 * two + 1 * one) / count : 0;
  return reply.code(200).send({
    id: nanoid(20),
    name,
    avatarUrl: `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=E11D2B&color=fff&size=200`,
    rating: +avg.toFixed(1),
    reviewsCount: count,
    isDealer: Math.random() > 0.7,
    dealerType: Math.random() > 0.7 ? rand(['DEALERSHIP', 'DISMANTLING']) : null,
    region: city.regionName,
    city: city.name,
    createdAt: new Date(Date.now() - randInt(60, 1500) * 86400000).toISOString(),
    badges: Math.random() > 0.4 ? [{ code: 'verified', label: 'Подтверждённый продавец' }] : [],
    ratingSummary: {
      average: +avg.toFixed(1),
      count,
      distribution: { '5': five, '4': four, '3': three, '2': two, '1': one },
    },
  });
}

function getUserReviews(_req: FastifyRequest, reply: FastifyReply) {
  const names = ['Хасан', 'Амирхан', 'Омар', 'Саид', 'Багаудин', 'Мурад', 'Азамат', 'Руслан'];
  const texts = [
    'Отличный продавец, машина как на фото. Рекомендую!',
    'Всё прошло гладко, документы в порядке. Спасибо!',
    'Авто соответствует описанию, торг был уместен.',
    'Быстрая сделка, продавец на связи. Доволен покупкой.',
    'Честный продавец, показал всё по машине. Беру не глядя в следующий раз.',
  ];
  const reviews = Array.from({ length: randInt(3, 8) }, () => {
    const author = rand(names);
    return {
      id: nanoid(20),
      authorName: author,
      authorAvatarUrl: `https://ui-avatars.com/api/?name=${encodeURIComponent(author)}&background=ddd&color=666&size=80`,
      rating: randInt(4, 5),
      type: 'BUYER_TO_SELLER',
      status: 'APPROVED',
      text: rand(texts),
      reply: Math.random() > 0.7 ? 'Спасибо за отзыв! Обращайтесь ещё.' : null,
      repliedAt:
        Math.random() > 0.7 ? new Date(Date.now() - randInt(1, 30) * 86400000).toISOString() : null,
      createdAt: new Date(Date.now() - randInt(7, 365) * 86400000).toISOString(),
    };
  });
  return reply.code(200).send({ items: reviews, page: { nextCursor: null, limit: 5 } });
}

// --- Main ---

async function main() {
  const app = Fastify({ logger: { level: 'info' } });

  await app.register(cors, { origin: true, credentials: true });

  const document = openApiDocument();
  await app.register(
    swagger as unknown as Parameters<typeof app.register>[0],
    { mode: 'static', specification: { document } } as never,
  );
  await app.register(swaggerUi, { routePrefix: '/docs' });
  app.get('/openapi.json', async () => document);
  app.get('/healthz', async () => ({ ok: true }));

  // Register all routes explicitly — no generic fallback
  for (const route of ROUTES) {
    const url = `${API_PREFIX}${toFastifyPath(route.path)}`;
    const method = route.method.toUpperCase() as 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

    // Match by method + path pattern
    const match = route.path;
    let handler: Parameters<typeof app.route>[0]['handler'];

    if (match === '/auth/login' && method === 'POST') handler = stubAuthLogin;
    else if (match === '/auth/refresh' && method === 'POST') handler = stubAuthRefresh;
    else if ((match === '/auth/me' || match === '/me') && method === 'GET') handler = stubAuthMe;
    else if (match === '/catalog/brands' && method === 'GET') handler = getCatalogBrands;
    else if (match === '/catalog/brands/popular' && method === 'GET')
      handler = getCatalogBrandsPopular;
    else if (match.startsWith('/catalog/brands/') && match.endsWith('/models') && method === 'GET')
      handler = getCatalogBrandsModels;
    else if (match === '/catalog/categories' && method === 'GET') handler = getCatalogCategories;
    else if (match === '/categories' && method === 'GET') handler = getCategories;
    else if (match === '/catalog/regions' && method === 'GET') handler = getCatalogRegions;
    else if (match.startsWith('/catalog/regions/') && match.endsWith('/cities') && method === 'GET')
      handler = getCatalogCities;
    else if (match === '/catalog/cities/popular' && method === 'GET') handler = getCitiesPopular;
    else if (
      match === '/categories/counts' ||
      (match === '/catalog/categories/counts' && method === 'GET')
    )
      handler = getCategoryCounts;
    else if (match === '/listings' && method === 'GET') handler = getListings;
    else if (match === '/listings/{id}' && method === 'GET') handler = getListingById;
    else if (match === '/listings/{id}/similar' && method === 'GET') handler = getListingSimilar;
    else if (match === '/listings/{id}/price-history' && method === 'GET')
      handler = getPriceHistory;
    else if (match === '/search/suggest' && method === 'GET') handler = getSuggest;
    else if (match === '/users/{id}' && method === 'GET') handler = getUserProfile;
    else if (match === '/users/{id}/reviews' && method === 'GET') handler = getUserReviews;
    else if (match === '/users/{id}/listings' && method === 'GET') handler = getListings;
    else {
      // Generic fallback
      handler = async (req: FastifyRequest, reply: FastifyReply) => {
        if (route.request?.params) {
          const r = route.request.params.safeParse(req.params);
          if (!r.success)
            return reply
              .code(422)
              .send(problem(422, 'Validation failed', 'params', flattenZodErrors(r.error)));
        }
        if (route.request?.query) {
          const r = route.request.query.safeParse(req.query);
          if (!r.success)
            return reply
              .code(422)
              .send(problem(422, 'Validation failed', 'query', flattenZodErrors(r.error)));
        }
        if (route.request?.body) {
          const r = route.request.body.safeParse(req.body ?? {});
          if (!r.success)
            return reply
              .code(422)
              .send(problem(422, 'Validation failed', 'body', flattenZodErrors(r.error)));
        }
        if (route.response === z.object({ items: z.any() }))
          return reply.code(200).send({ items: [] });
        if (route.response === z.object({ items: z.any(), page: z.any() }))
          return reply.code(200).send({ items: [], page: { nextCursor: null, limit: 20 } });
        if (route.response === z.object({ ok: z.literal(true) }))
          return reply.code(200).send({ ok: true });
        return reply.code(200).send({});
      };
    }

    app.route({ method, url, handler });
  }

  // Extra stub routes not in ROUTES (recently-viewed) — keep console clean.
  app.get('/v1/me/recently-viewed', async (_req, reply) => reply.code(200).send({ items: [] }));
  app.post('/v1/me/recently-viewed', async (_req, reply) => reply.code(200).send({ ok: true }));

  app.setNotFoundHandler((_req, reply) => {
    reply.code(404).send(problem(404, 'Not found'));
  });

  await app.listen({ port: PORT, host: HOST });
  app.log.info(
    `mock-api ready: http://${HOST}:${PORT}${API_PREFIX}  ·  docs: http://${HOST}:${PORT}/docs`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
