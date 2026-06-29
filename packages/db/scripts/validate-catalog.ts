// Sanity-check для CSV-датасетов каталога (brands / models / generations).
//
// Выходной формат — стек ошибок с указанием файла, строки, колонки. При наличии
// хоть одной ошибки скрипт падает с exit 1. Запускается локально, в CI и
// автоматически перед `pnpm import:catalog`.
//
// Документация — packages/db/data/SOURCES.md (правила колонок source_url,
// year_start, year_end, is_current, обязательность priority-моделей).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseCsv } from './csv.js';
import { isValidSlug } from './slug.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.resolve(__dirname, '..', 'data');

const BODY_TYPES = new Set([
  'SEDAN',
  'HATCHBACK',
  'WAGON',
  'SUV',
  'COUPE',
  'CABRIO',
  'PICKUP',
  'MINIVAN',
  'LIFTBACK',
  'CROSSOVER',
  'LIMO',
]);

const SETTLEMENT_TYPES = new Set([
  'CITY',
  'TOWN',
  'PGT',
  'VILLAGE',
  'SELO',
  'AUL',
  'STANITSA',
  'KHUTOR',
]);

const CURRENT_YEAR = new Date().getFullYear();
const MIN_YEAR = 1930;

export interface BrandRow {
  slug: string;
  name_ru: string;
  name_en: string;
  country: string;
  source_url: string;
}

export interface ModelRow {
  brand_slug: string;
  slug: string;
  name: string;
  body_types_csv: string;
  year_start: string;
  year_end: string;
  source_url: string;
}

export interface GenerationRow {
  brand_slug: string;
  model_slug: string;
  name: string;
  year_start: string;
  year_end: string;
  is_current: string;
  source_url: string;
}

export interface RegionRow {
  iso: string;
  name: string;
  priority_weight: string;
  source_url: string;
}

export interface CityRow {
  region_iso: string;
  name: string;
  type: string;
  lat: string;
  lng: string;
  population: string;
  popular: string;
  source_url: string;
}

export interface CatalogDataset {
  brands: BrandRow[];
  models: ModelRow[];
  generations: GenerationRow[];
  regions: RegionRow[];
  cities: CityRow[];
  priority: { brand: string; model: string }[];
}

export interface ValidationIssue {
  file: string;
  rowIndex: number; // 0-based, не считая заголовка
  column?: string;
  message: string;
}

export function loadDataset(dir: string = DATA_DIR): CatalogDataset {
  const brandsRaw = fs.readFileSync(path.join(dir, 'brands.csv'), 'utf8');
  const modelsRaw = fs.readFileSync(path.join(dir, 'models.csv'), 'utf8');
  const generationsRaw = fs.readFileSync(path.join(dir, 'generations.csv'), 'utf8');
  const regionsRaw = fs.readFileSync(path.join(dir, 'regions.csv'), 'utf8');
  const citiesRaw = fs.readFileSync(path.join(dir, 'cities.csv'), 'utf8');
  const priorityRaw = fs.readFileSync(path.join(dir, 'ru-market-priority.txt'), 'utf8');

  const priority = priorityRaw
    .split(/\r?\n/)
    .map((l) => l.replace(/#.*$/, '').trim())
    .filter((l) => l.length > 0)
    .map((line) => {
      const [brand, model] = line.split('/');
      return { brand: (brand ?? '').trim(), model: (model ?? '').trim() };
    });

  return {
    brands: parseCsv(brandsRaw).rows as unknown as BrandRow[],
    models: parseCsv(modelsRaw).rows as unknown as ModelRow[],
    generations: parseCsv(generationsRaw).rows as unknown as GenerationRow[],
    regions: parseCsv(regionsRaw).rows as unknown as RegionRow[],
    cities: parseCsv(citiesRaw).rows as unknown as CityRow[],
    priority,
  };
}

function isUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function parseYear(s: string): number | null {
  if (s.trim() === '') return null;
  if (!/^\d{4}$/.test(s.trim())) return Number.NaN;
  return Number(s);
}

export function validate(dataset: CatalogDataset): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const { brands, models, generations, regions, cities, priority } = dataset;

  // ---- brands ----
  const brandSlugs = new Set<string>();
  brands.forEach((b, i) => {
    if (!b.slug) issues.push({ file: 'brands.csv', rowIndex: i, column: 'slug', message: 'empty slug' });
    else if (!isValidSlug(b.slug))
      issues.push({ file: 'brands.csv', rowIndex: i, column: 'slug', message: `invalid slug "${b.slug}"` });
    else if (brandSlugs.has(b.slug))
      issues.push({ file: 'brands.csv', rowIndex: i, column: 'slug', message: `duplicate slug "${b.slug}"` });
    else brandSlugs.add(b.slug);

    if (!b.name_ru) issues.push({ file: 'brands.csv', rowIndex: i, column: 'name_ru', message: 'empty name_ru' });
    if (!b.name_en) issues.push({ file: 'brands.csv', rowIndex: i, column: 'name_en', message: 'empty name_en' });
    if (!b.country) issues.push({ file: 'brands.csv', rowIndex: i, column: 'country', message: 'empty country' });
    if (!b.source_url || !isUrl(b.source_url))
      issues.push({ file: 'brands.csv', rowIndex: i, column: 'source_url', message: `invalid source_url "${b.source_url}"` });
  });

  // ---- models ----
  const modelKeys = new Set<string>();
  models.forEach((m, i) => {
    if (!m.brand_slug || !brandSlugs.has(m.brand_slug)) {
      issues.push({
        file: 'models.csv',
        rowIndex: i,
        column: 'brand_slug',
        message: `unknown brand_slug "${m.brand_slug}"`,
      });
    }
    if (!m.slug) {
      issues.push({ file: 'models.csv', rowIndex: i, column: 'slug', message: 'empty slug' });
    } else if (!isValidSlug(m.slug)) {
      issues.push({ file: 'models.csv', rowIndex: i, column: 'slug', message: `invalid slug "${m.slug}"` });
    } else {
      const key = `${m.brand_slug}/${m.slug}`;
      if (modelKeys.has(key)) {
        issues.push({ file: 'models.csv', rowIndex: i, column: 'slug', message: `duplicate "${key}"` });
      } else modelKeys.add(key);
    }
    if (!m.name) issues.push({ file: 'models.csv', rowIndex: i, column: 'name', message: 'empty name' });

    const bodyTypes = m.body_types_csv.split(/\s*\|\s*/).filter(Boolean);
    if (bodyTypes.length === 0) {
      issues.push({
        file: 'models.csv',
        rowIndex: i,
        column: 'body_types_csv',
        message: 'at least one body type required',
      });
    }
    bodyTypes.forEach((bt) => {
      if (!BODY_TYPES.has(bt)) {
        issues.push({
          file: 'models.csv',
          rowIndex: i,
          column: 'body_types_csv',
          message: `unknown body type "${bt}" — ожидается одно из ${[...BODY_TYPES].join('|')}`,
        });
      }
    });

    const ys = parseYear(m.year_start);
    const ye = parseYear(m.year_end);
    if (ys === null || Number.isNaN(ys) || ys < MIN_YEAR || ys > CURRENT_YEAR) {
      issues.push({
        file: 'models.csv',
        rowIndex: i,
        column: 'year_start',
        message: `year_start вне [${MIN_YEAR}, ${CURRENT_YEAR}]: "${m.year_start}"`,
      });
    }
    if (ye !== null) {
      if (Number.isNaN(ye) || ye < MIN_YEAR || ye > CURRENT_YEAR + 1) {
        issues.push({
          file: 'models.csv',
          rowIndex: i,
          column: 'year_end',
          message: `year_end вне [${MIN_YEAR}, ${CURRENT_YEAR + 1}]: "${m.year_end}"`,
        });
      } else if (ys !== null && !Number.isNaN(ys) && ye < ys) {
        issues.push({
          file: 'models.csv',
          rowIndex: i,
          column: 'year_end',
          message: `year_end < year_start (${ye} < ${ys})`,
        });
      }
    }

    if (!m.source_url || !isUrl(m.source_url)) {
      issues.push({
        file: 'models.csv',
        rowIndex: i,
        column: 'source_url',
        message: `invalid source_url "${m.source_url}"`,
      });
    }
  });

  // ---- generations ----
  const genKeys = new Set<string>();
  generations.forEach((g, i) => {
    const modelKey = `${g.brand_slug}/${g.model_slug}`;
    if (!modelKeys.has(modelKey)) {
      issues.push({
        file: 'generations.csv',
        rowIndex: i,
        column: 'model_slug',
        message: `unknown model "${modelKey}"`,
      });
    }
    if (!g.name) issues.push({ file: 'generations.csv', rowIndex: i, column: 'name', message: 'empty name' });

    const ys = parseYear(g.year_start);
    const ye = parseYear(g.year_end);
    const isCurrent = g.is_current === 'true';

    if (ys === null || Number.isNaN(ys) || ys < MIN_YEAR || ys > CURRENT_YEAR) {
      issues.push({
        file: 'generations.csv',
        rowIndex: i,
        column: 'year_start',
        message: `year_start вне [${MIN_YEAR}, ${CURRENT_YEAR}]: "${g.year_start}"`,
      });
    }
    if (ye !== null) {
      if (Number.isNaN(ye) || ye < MIN_YEAR || ye > CURRENT_YEAR + 1) {
        issues.push({
          file: 'generations.csv',
          rowIndex: i,
          column: 'year_end',
          message: `year_end вне [${MIN_YEAR}, ${CURRENT_YEAR + 1}]: "${g.year_end}"`,
        });
      } else if (ys !== null && !Number.isNaN(ys) && ye < ys) {
        issues.push({
          file: 'generations.csv',
          rowIndex: i,
          column: 'year_end',
          message: `year_end < year_start (${ye} < ${ys})`,
        });
      }
    }

    if (isCurrent && ye !== null) {
      issues.push({
        file: 'generations.csv',
        rowIndex: i,
        column: 'is_current',
        message: 'is_current=true несовместим с заданным year_end',
      });
    }
    if (g.is_current && g.is_current !== 'true' && g.is_current !== 'false') {
      issues.push({
        file: 'generations.csv',
        rowIndex: i,
        column: 'is_current',
        message: `is_current ожидает true/false, получено "${g.is_current}"`,
      });
    }

    const key = `${modelKey}/${g.name}`;
    if (genKeys.has(key)) {
      issues.push({
        file: 'generations.csv',
        rowIndex: i,
        column: 'name',
        message: `duplicate generation "${key}"`,
      });
    } else genKeys.add(key);

    if (!g.source_url || !isUrl(g.source_url)) {
      issues.push({
        file: 'generations.csv',
        rowIndex: i,
        column: 'source_url',
        message: `invalid source_url "${g.source_url}"`,
      });
    }
  });

  // ---- regions ----
  const regionIsos = new Set<string>();
  const ISO_RE = /^RU-[A-Z]{2,3}$/;
  regions.forEach((r, i) => {
    if (!r.iso) {
      issues.push({ file: 'regions.csv', rowIndex: i, column: 'iso', message: 'empty iso' });
    } else if (!ISO_RE.test(r.iso)) {
      issues.push({
        file: 'regions.csv',
        rowIndex: i,
        column: 'iso',
        message: `invalid ISO-3166-2 code "${r.iso}" — ожидается формат RU-XX(X)`,
      });
    } else if (regionIsos.has(r.iso)) {
      issues.push({ file: 'regions.csv', rowIndex: i, column: 'iso', message: `duplicate iso "${r.iso}"` });
    } else {
      regionIsos.add(r.iso);
    }
    if (!r.name) issues.push({ file: 'regions.csv', rowIndex: i, column: 'name', message: 'empty name' });

    if (r.priority_weight !== undefined && r.priority_weight !== '') {
      const w = Number(r.priority_weight);
      if (!Number.isInteger(w) || w < 0 || w > 1000) {
        issues.push({
          file: 'regions.csv',
          rowIndex: i,
          column: 'priority_weight',
          message: `priority_weight ожидает integer ∈ [0, 1000], получено "${r.priority_weight}"`,
        });
      }
    }

    if (!r.source_url || !isUrl(r.source_url)) {
      issues.push({
        file: 'regions.csv',
        rowIndex: i,
        column: 'source_url',
        message: `invalid source_url "${r.source_url}"`,
      });
    }
  });

  // ---- cities ----
  const cityKeys = new Set<string>();
  cities.forEach((c, i) => {
    if (!regionIsos.has(c.region_iso)) {
      issues.push({
        file: 'cities.csv',
        rowIndex: i,
        column: 'region_iso',
        message: `unknown region_iso "${c.region_iso}"`,
      });
    }
    if (!c.name) issues.push({ file: 'cities.csv', rowIndex: i, column: 'name', message: 'empty name' });
    else {
      const key = `${c.region_iso}/${c.name}`;
      if (cityKeys.has(key)) {
        issues.push({ file: 'cities.csv', rowIndex: i, column: 'name', message: `duplicate "${key}"` });
      } else cityKeys.add(key);
    }

    if (c.type && !SETTLEMENT_TYPES.has(c.type)) {
      issues.push({
        file: 'cities.csv',
        rowIndex: i,
        column: 'type',
        message: `unknown settlement type "${c.type}" — ожидается одно из ${[...SETTLEMENT_TYPES].join('|')}`,
      });
    }

    const lat = Number(c.lat);
    const lng = Number(c.lng);
    if (c.lat.trim() === '' || Number.isNaN(lat) || lat < -90 || lat > 90) {
      issues.push({ file: 'cities.csv', rowIndex: i, column: 'lat', message: `invalid lat "${c.lat}"` });
    }
    if (c.lng.trim() === '' || Number.isNaN(lng) || lng < -180 || lng > 180) {
      issues.push({ file: 'cities.csv', rowIndex: i, column: 'lng', message: `invalid lng "${c.lng}"` });
    }

    if (c.population.trim() !== '') {
      const pop = Number(c.population);
      if (!Number.isInteger(pop) || pop < 0) {
        issues.push({
          file: 'cities.csv',
          rowIndex: i,
          column: 'population',
          message: `invalid population "${c.population}"`,
        });
      }
    }

    if (c.popular && c.popular !== 'true' && c.popular !== 'false') {
      issues.push({
        file: 'cities.csv',
        rowIndex: i,
        column: 'popular',
        message: `popular ожидает true/false, получено "${c.popular}"`,
      });
    }

    if (!c.source_url || !isUrl(c.source_url)) {
      issues.push({
        file: 'cities.csv',
        rowIndex: i,
        column: 'source_url',
        message: `invalid source_url "${c.source_url}"`,
      });
    }
  });

  // ---- priority models ----
  priority.forEach((p, i) => {
    const key = `${p.brand}/${p.model}`;
    if (!modelKeys.has(key)) {
      issues.push({
        file: 'ru-market-priority.txt',
        rowIndex: i,
        message: `priority model "${key}" отсутствует в models.csv`,
      });
    }
  });

  return issues;
}

function formatIssues(issues: ValidationIssue[]): string {
  return issues
    .map((i) => `  ${i.file}:row ${i.rowIndex + 2}${i.column ? ` (${i.column})` : ''}: ${i.message}`)
    .join('\n');
}

async function main(): Promise<void> {
  const dataset = loadDataset();
  const issues = validate(dataset);
  if (issues.length === 0) {
    console.log(
      `[validate-catalog] OK — brands=${dataset.brands.length}, models=${dataset.models.length}, generations=${dataset.generations.length}, regions=${dataset.regions.length}, cities=${dataset.cities.length}, priority=${dataset.priority.length}`,
    );
    return;
  }
  console.error(`[validate-catalog] ${issues.length} issue(s):\n${formatIssues(issues)}`);
  process.exit(1);
}

const isMain = (() => {
  if (!process.argv[1]) return false;
  const argvHref = new URL(`file://${process.argv[1].replace(/\\/g, '/')}`).href;
  return import.meta.url === argvHref;
})();
if (isMain) {
  main().catch((err: unknown) => {
    console.error('[validate-catalog] failed:', err);
    process.exit(1);
  });
}
