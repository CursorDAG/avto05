import { publicEnv } from '@/lib/env';

// Данные для sitemap-index: /sitemap.xml перечисляет шарды, /sitemap/<id>.xml
// отдаёт до 1000 URL. Next не генерирует индекс сам — маршруты лежат в
// app/sitemap.xml и app/sitemap/[id].
//
// Шарды строятся по курсорам пагинации API: один проход по каталогу запоминает
// стартовый курсор каждого блока в 1000 объявлений (в память попадают только
// курсоры, не сами объявления). Дальше каждый шард делает ~10 запросов за своим
// блоком вместо того, чтобы листать каталог с начала. Потолка в 50 000 URL
// больше нет — шардов столько, сколько нужно по факту.

const LISTINGS_PAGE_SIZE = 100;
const CHUNK_SIZE = 1000;
const MEMORY_TTL_MS = 30 * 60 * 1000;

export interface SitemapListing {
  shortId: string;
  publishedAt: string | null;
}

export interface SitemapEntry {
  url: string;
  lastModified?: Date;
  changeFrequency?: string;
  priority?: number;
}

interface ChunkIndex {
  /** null — начало каталога; далее стартовые курсоры блоков. */
  starts: Array<string | null>;
  total: number;
}

let chunkCache: { at: number; index: ChunkIndex } | null = null;

export function siteBase(): string {
  return publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '');
}

function apiBase(): string {
  return publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '').replace(
    'http://localhost',
    'http://127.0.0.1',
  );
}

interface ListingPage {
  items: SitemapListing[];
  page?: { nextCursor: string | null };
}

async function fetchPage(cursor: string | null): Promise<ListingPage | null> {
  const params = new URLSearchParams({ limit: String(LISTINGS_PAGE_SIZE), sort: 'DATE_DESC' });
  if (cursor) params.set('cursor', cursor);

  const res = await fetch(`${apiBase()}/listings?${params.toString()}`, {
    next: { revalidate: 3600 },
    headers: { accept: 'application/json' },
  }).catch(() => null);
  if (!res || !res.ok) return null;

  try {
    return (await res.json()) as ListingPage;
  } catch {
    return null;
  }
}

async function loadChunkIndex(): Promise<ChunkIndex> {
  if (chunkCache && Date.now() - chunkCache.at < MEMORY_TTL_MS) {
    return chunkCache.index;
  }

  const starts: Array<string | null> = [null];
  let cursor: string | null = null;
  let total = 0;
  let nextCheckpoint = CHUNK_SIZE;

  try {
    while (true) {
      const page = await fetchPage(cursor);
      if (!page || page.items.length === 0) break;

      total += page.items.length;
      const next = page.page?.nextCursor ?? null;
      if (!next) break;

      if (total >= nextCheckpoint) {
        starts.push(next);
        nextCheckpoint += CHUNK_SIZE;
      }
      cursor = next;
    }
  } catch (error) {
    console.error('sitemap: listing index walk failed', error);
  }

  // Ровно кратный размер: последний записанный курсор ведёт в несуществующий блок.
  if (total > 0 && total % CHUNK_SIZE === 0 && starts.length > 1) {
    starts.pop();
  }

  const index: ChunkIndex = { starts, total };
  chunkCache = { at: Date.now(), index };
  return index;
}

// id=0 — страницы и бренды, дальше по одному шарду на 1000 объявлений.
export async function sitemapShardIds(): Promise<number[]> {
  const { starts } = await loadChunkIndex();
  return Array.from({ length: starts.length + 1 }, (_, id) => id);
}

async function loadChunk(startCursor: string | null): Promise<SitemapListing[]> {
  const items: SitemapListing[] = [];
  let cursor = startCursor;

  while (items.length < CHUNK_SIZE) {
    const page = await fetchPage(cursor);
    if (!page || page.items.length === 0) break;
    items.push(...page.items);

    const next = page.page?.nextCursor ?? null;
    if (!next || items.length >= CHUNK_SIZE) break;
    cursor = next;
  }

  return items.slice(0, CHUNK_SIZE);
}

export async function shardEntries(id: number): Promise<SitemapEntry[]> {
  const base = siteBase();
  const now = new Date();

  if (id === 0) {
    return [...staticPages(base, now), ...(await brandPages(base, now))];
  }

  const { starts } = await loadChunkIndex();
  const start = starts[id - 1];
  if (start === undefined) return [];

  const listings = await loadChunk(start);
  return listings.map((listing) => ({
    url: `${base}/listing/${listing.shortId}`,
    lastModified: listing.publishedAt ? new Date(listing.publishedAt) : now,
    changeFrequency: 'weekly',
    priority: 0.8,
  }));
}

function staticPages(base: string, now: Date): SitemapEntry[] {
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: `${base}/search`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${base}/parts`, lastModified: now, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${base}/brands`, lastModified: now, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${base}/dismantlers`, lastModified: now, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${base}/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${base}/contacts`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${base}/rules`, lastModified: now, changeFrequency: 'monthly', priority: 0.3 },
    { url: `${base}/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${base}/legal/cookies`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
  ];
}

async function brandPages(base: string, now: Date): Promise<SitemapEntry[]> {
  try {
    const res = await fetch(`${apiBase()}/catalog/brands/popular?limit=50`, {
      next: { revalidate: 86400 },
      headers: { accept: 'application/json' },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { items: Array<{ id: string }> };
    return data.items.map((brand) => ({
      url: `${base}/search?brandId=${encodeURIComponent(brand.id)}`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.7,
    }));
  } catch (error) {
    console.error('sitemap: brands fetch failed', error);
    return [];
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function renderUrlset(entries: SitemapEntry[]): string {
  const urls = entries
    .map((entry) => {
      const parts = [`<loc>${escapeXml(entry.url)}</loc>`];
      if (entry.lastModified) parts.push(`<lastmod>${entry.lastModified.toISOString()}</lastmod>`);
      if (entry.changeFrequency) parts.push(`<changefreq>${entry.changeFrequency}</changefreq>`);
      if (entry.priority !== undefined) parts.push(`<priority>${entry.priority}</priority>`);
      return `  <url>${parts.join('')}</url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}
