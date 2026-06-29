// Импорт населённых пунктов Дагестана из OpenStreetMap через Overpass API.
//
// Источник: OSM (лицензия ODbL). Запрос тянет все place=city|town|village|
// hamlet|isolated_dwelling внутри relation["ISO3166-2"="RU-DA"]. Результат
// кэшируется в data/sources/osm-dagestan-raw.json. Из него строятся CityRow
// и мёржатся в data/cities.csv: существующие записи (по region_iso+name)
// обновляются (lat/lng/population/source_url), тип остаётся прежним; новые
// добавляются с popular=false.
//
// Использование:
//   tsx packages/db/scripts/import-osm-dagestan.ts
//   OSM_REUSE_RAW=1 tsx packages/db/scripts/import-osm-dagestan.ts  — reuse cache

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseCsv } from './csv.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const SOURCES_DIR = path.join(DATA_DIR, 'sources');
const RAW_FILE = path.join(SOURCES_DIR, 'osm-dagestan-raw.json');
const CITIES_CSV = path.join(DATA_DIR, 'cities.csv');

const REGION_ISO = 'RU-DA';

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.openstreetmap.ru/api/interpreter',
];

const OVERPASS_QUERY = `
[out:json][timeout:180];
area["ISO3166-2"="RU-DA"][admin_level=4]->.da;
(
  node["place"~"^(city|town|village|hamlet|isolated_dwelling)$"](area.da);
  way["place"~"^(city|town|village|hamlet|isolated_dwelling)$"](area.da);
  relation["place"~"^(city|town|village|hamlet|isolated_dwelling)$"](area.da);
);
out center tags;
`;

interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

interface CityRow {
  region_iso: string;
  name: string;
  type: string;
  lat: string;
  lng: string;
  population: string;
  popular: string;
  source_url: string;
}

async function fetchOverpass(): Promise<unknown> {
  let lastErr: unknown = null;
  for (const url of OVERPASS_ENDPOINTS) {
    try {
      console.log(`[osm] POST ${url}`);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
          'User-Agent': 'avto05.ru-catalog-import/1.0 (+https://avto05.ru; contact=ops@avto05.ru)',
        },
        body: `data=${encodeURIComponent(OVERPASS_QUERY)}`,
      });
      if (!res.ok) {
        console.warn(`[osm] ${url} -> ${res.status}`);
        lastErr = new Error(`${url} -> ${res.status}`);
        continue;
      }
      return (await res.json()) as unknown;
    } catch (err) {
      console.warn(`[osm] ${url} failed: ${String(err)}`);
      lastErr = err;
    }
  }
  throw new Error(`[osm] all endpoints failed: ${String(lastErr)}`);
}

const CYR_RE = /[А-Яа-яЁё]/;

function pickName(tags: Record<string, string> | undefined): string | null {
  if (!tags) return null;
  const nr = tags['name:ru'];
  if (nr && CYR_RE.test(nr)) return nr.trim();
  const n = tags['name'];
  if (n && CYR_RE.test(n)) return n.trim();
  return null;
}

type SettlementType =
  | 'CITY'
  | 'TOWN'
  | 'PGT'
  | 'VILLAGE'
  | 'SELO'
  | 'AUL'
  | 'STANITSA'
  | 'KHUTOR';

function mapType(tags: Record<string, string>): SettlementType {
  const place = tags['place'];
  const name = (tags['name:ru'] ?? tags['name'] ?? '').toLowerCase();
  const placeType = tags['place_type'] ?? '';
  switch (place) {
    case 'city':
      return 'CITY';
    case 'town':
      if (name.startsWith('пгт') || placeType === 'urban_settlement') return 'PGT';
      return 'TOWN';
    case 'village': {
      if (name.startsWith('станица')) return 'STANITSA';
      if (name.startsWith('хутор')) return 'KHUTOR';
      if (name.startsWith('аул') || placeType === 'aul') return 'AUL';
      return 'SELO';
    }
    case 'hamlet':
    case 'isolated_dwelling':
      return 'KHUTOR';
    default:
      return 'SELO';
  }
}

function rankType(t: string): number {
  const order: Record<string, number> = {
    CITY: 7,
    TOWN: 6,
    PGT: 5,
    STANITSA: 4,
    AUL: 3,
    SELO: 3,
    VILLAGE: 2,
    KHUTOR: 1,
  };
  return order[t] ?? 0;
}

function getLatLon(el: OsmElement): { lat: number; lon: number } | null {
  if (typeof el.lat === 'number' && typeof el.lon === 'number') return { lat: el.lat, lon: el.lon };
  if (el.center) return { lat: el.center.lat, lon: el.center.lon };
  return null;
}

function haversineM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6_371_000;
  const toRad = (d: number): number => (d * Math.PI) / 180;
  const phi1 = toRad(a.lat);
  const phi2 = toRad(b.lat);
  const dphi = toRad(b.lat - a.lat);
  const dlam = toRad(b.lon - a.lon);
  const s =
    Math.sin(dphi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dlam / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function csvEscape(v: string): string {
  if (/[",\n\r]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

function writeCsv(rows: CityRow[]): string {
  const headers = [
    'region_iso',
    'name',
    'type',
    'lat',
    'lng',
    'population',
    'popular',
    'source_url',
  ];
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      [r.region_iso, r.name, r.type, r.lat, r.lng, r.population, r.popular, r.source_url]
        .map(csvEscape)
        .join(','),
    );
  }
  return lines.join('\n') + '\n';
}

interface Candidate {
  name: string;
  type: SettlementType;
  lat: number;
  lon: number;
  population: string;
  source_url: string;
}

function buildCandidates(elements: OsmElement[]): {
  cands: Candidate[];
  skippedNoName: number;
  skippedNoCoord: number;
} {
  const cands: Candidate[] = [];
  let skippedNoName = 0;
  let skippedNoCoord = 0;
  for (const el of elements) {
    const name = pickName(el.tags);
    if (!name) {
      skippedNoName++;
      continue;
    }
    const coord = getLatLon(el);
    if (!coord) {
      skippedNoCoord++;
      continue;
    }
    const type = mapType(el.tags!);
    const popStr = (el.tags!['population'] ?? '').replace(/\s+/g, '').replace(/[^0-9]/g, '');
    const source_url = `https://www.openstreetmap.org/${el.type}/${el.id}`;
    cands.push({ name, type, lat: coord.lat, lon: coord.lon, population: popStr, source_url });
  }
  return { cands, skippedNoName, skippedNoCoord };
}

function dedup(cands: Candidate[]): Candidate[] {
  const byName = new Map<string, Candidate[]>();
  for (const c of cands) {
    const arr = byName.get(c.name) ?? [];
    arr.push(c);
    byName.set(c.name, arr);
  }
  const out: Candidate[] = [];
  for (const [, arr] of byName) {
    if (arr.length === 1) {
      out.push(arr[0]!);
      continue;
    }
    const groups: Candidate[][] = [];
    for (const c of arr) {
      let placed = false;
      for (const g of groups) {
        if (haversineM(c, g[0]!) < 500) {
          g.push(c);
          placed = true;
          break;
        }
      }
      if (!placed) groups.push([c]);
    }
    for (const g of groups) {
      g.sort((a, b) => {
        const ap = a.population !== '' ? 1 : 0;
        const bp = b.population !== '' ? 1 : 0;
        if (ap !== bp) return bp - ap;
        return rankType(b.type) - rankType(a.type);
      });
      out.push(g[0]!);
    }
  }
  return out;
}

async function main(): Promise<void> {
  fs.mkdirSync(SOURCES_DIR, { recursive: true });

  let raw: unknown;
  if (process.env.OSM_REUSE_RAW === '1' && fs.existsSync(RAW_FILE)) {
    console.log('[osm] reusing cached raw');
    raw = JSON.parse(fs.readFileSync(RAW_FILE, 'utf8')) as unknown;
  } else {
    raw = await fetchOverpass();
    fs.writeFileSync(RAW_FILE, JSON.stringify(raw, null, 2), 'utf8');
    console.log(`[osm] raw saved -> ${RAW_FILE}`);
  }

  const elements = ((raw as { elements?: OsmElement[] }).elements ?? []) as OsmElement[];
  console.log(`[osm] elements=${elements.length}`);

  const { cands, skippedNoName, skippedNoCoord } = buildCandidates(elements);
  console.log(
    `[osm] skipped no-name=${skippedNoName} no-coord=${skippedNoCoord}, candidates=${cands.length}`,
  );

  const dedupCands = dedup(cands);
  console.log(`[osm] dedup candidates=${dedupCands.length}`);

  const csvRaw = fs.readFileSync(CITIES_CSV, 'utf8');
  const existing = parseCsv(csvRaw).rows as unknown as CityRow[];
  const byKey = new Map<string, CityRow>();
  for (const r of existing) byKey.set(`${r.region_iso}\t${r.name}`, r);

  const existingDaBefore = existing.filter((r) => r.region_iso === REGION_ISO).length;

  let created = 0;
  let updated = 0;
  for (const c of dedupCands) {
    const key = `${REGION_ISO}\t${c.name}`;
    const row = byKey.get(key);
    const lat = c.lat.toFixed(4);
    const lng = c.lon.toFixed(4);
    if (row) {
      row.lat = lat;
      row.lng = lng;
      if (c.population !== '') row.population = c.population;
      row.source_url = c.source_url;
      updated++;
    } else {
      byKey.set(key, {
        region_iso: REGION_ISO,
        name: c.name,
        type: c.type,
        lat,
        lng,
        population: c.population,
        popular: 'false',
        source_url: c.source_url,
      });
      created++;
    }
  }

  const all = [...byKey.values()].sort((a, b) => {
    if (a.region_iso !== b.region_iso) return a.region_iso.localeCompare(b.region_iso);
    return a.name.localeCompare(b.name, 'ru');
  });

  fs.writeFileSync(CITIES_CSV, writeCsv(all), 'utf8');
  const existingDaAfter = all.filter((r) => r.region_iso === REGION_ISO).length;
  console.log(
    `[osm] cities.csv merged: created=${created}, updated=${updated}, RU-DA before=${existingDaBefore}, after=${existingDaAfter}, total=${all.length}`,
  );
}

const isMain = (() => {
  if (!process.argv[1]) return false;
  const argvHref = new URL(`file://${process.argv[1].replace(/\\/g, '/')}`).href;
  return import.meta.url === argvHref;
})();
if (isMain) {
  main().catch((err: unknown) => {
    console.error('[osm] FAILED', err);
    process.exit(1);
  });
}
