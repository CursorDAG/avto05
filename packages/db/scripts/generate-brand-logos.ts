import { PrismaClient } from '@prisma/client';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as si from 'simple-icons';

const OUT_DIR = path.resolve(
  __dirname,
  '..',
  '..',
  '..',
  'apps',
  'web',
  'public',
  'brand-logos',
);

const MONOGRAM_FG = '#C8121F';
const MONOGRAM_BG = '#FFE0E3';
const MONOGRAM_STROKE = '#E11D2B';

function pascalCase(slug: string): string {
  return slug
    .split(/[^a-z0-9]+/i)
    .filter(Boolean)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase())
    .join('');
}

function findSimpleIcon(slug: string, name: string): si.SimpleIcon | null {
  const candidates = new Set<string>();
  candidates.add(`si${pascalCase(slug)}`);
  candidates.add(`si${pascalCase(name)}`);

  const stripped = name.replace(/\([^)]*\)/g, '').trim();
  if (stripped !== name) candidates.add(`si${pascalCase(stripped)}`);

  for (const key of candidates) {
    const icon = (si as unknown as Record<string, si.SimpleIcon | undefined>)[key];
    if (icon && typeof icon.path === 'string') return icon;
  }
  return null;
}

function reducePathPrecision(path: string, decimals: number): string {
  return path.replace(/-?\d+\.\d+/g, (m) => {
    const n = Number.parseFloat(m);
    if (!Number.isFinite(n)) return m;
    const rounded = Number(n.toFixed(decimals));
    return String(rounded);
  });
}

const SIZE_BUDGET = 5 * 1024;

function brandSvg(icon: si.SimpleIcon): { svg: string; bytes: number; ok: boolean } {
  let path = icon.path;
  const render = (p: string): string =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" role="img" aria-label="${escapeAttr(
      icon.title,
    )}"><path fill="#${icon.hex}" d="${p}"/></svg>`;

  let svg = render(path);
  for (const decimals of [3, 2, 1, 0]) {
    const bytes = Buffer.byteLength(svg, 'utf8');
    if (bytes <= SIZE_BUDGET) return { svg, bytes, ok: true };
    path = reducePathPrecision(icon.path, decimals);
    svg = render(path);
  }
  return { svg, bytes: Buffer.byteLength(svg, 'utf8'), ok: false };
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function monogramLetters(name: string): string {
  const cleaned = name.replace(/[()]/g, ' ').replace(/[ёЁ]/g, 'е').trim();
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return '?';

  if (tokens.length === 1) {
    const t = tokens[0]!;
    return t.length >= 2 ? t.slice(0, 2).toUpperCase() : t.toUpperCase();
  }

  return (tokens[0]!.charAt(0) + tokens[1]!.charAt(0)).toUpperCase();
}

function monogramSvg(name: string): string {
  const letters = monogramLetters(name);
  const fontSize = letters.length === 1 ? 13 : 10;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" role="img" aria-label="${escapeAttr(
    name,
  )}"><circle cx="12" cy="12" r="11" fill="${MONOGRAM_BG}" stroke="${MONOGRAM_STROKE}" stroke-width="1"/><text x="12" y="12" fill="${MONOGRAM_FG}" font-family="Inter,system-ui,Arial,sans-serif" font-weight="700" font-size="${fontSize}" text-anchor="middle" dominant-baseline="central">${letters}</text></svg>`;
}

interface BrandRow {
  slug: string;
  name: string;
}

async function loadBrands(prisma: PrismaClient): Promise<BrandRow[]> {
  const brands = await prisma.brand.findMany({
    select: { slug: true, name: true },
    orderBy: { slug: 'asc' },
  });
  return brands;
}

interface GenerateResult {
  total: number;
  fromSimpleIcons: number;
  monogram: number;
  totalBytes: number;
  details: Array<{ slug: string; source: 'simple-icons' | 'monogram'; bytes: number }>;
}

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

export async function generateBrandLogos(prisma: PrismaClient): Promise<GenerateResult> {
  const brands = await loadBrands(prisma);
  ensureDir(OUT_DIR);

  const result: GenerateResult = {
    total: brands.length,
    fromSimpleIcons: 0,
    monogram: 0,
    totalBytes: 0,
    details: [],
  };

  for (const brand of brands) {
    const icon = findSimpleIcon(brand.slug, brand.name);
    let svg: string;
    let source: 'simple-icons' | 'monogram';

    if (icon) {
      const built = brandSvg(icon);
      if (built.ok) {
        svg = built.svg;
        source = 'simple-icons';
        result.fromSimpleIcons += 1;
      } else {
        svg = monogramSvg(brand.name);
        source = 'monogram';
        result.monogram += 1;
      }
    } else {
      svg = monogramSvg(brand.name);
      source = 'monogram';
      result.monogram += 1;
    }

    const file = path.join(OUT_DIR, `${brand.slug}.svg`);
    fs.writeFileSync(file, svg, 'utf8');
    const bytes = Buffer.byteLength(svg, 'utf8');
    result.totalBytes += bytes;
    result.details.push({ slug: brand.slug, source, bytes });
  }

  return result;
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    const result = await generateBrandLogos(prisma);
    console.log(
      `Brand logos generated: total=${result.total}, simple-icons=${result.fromSimpleIcons}, monogram=${result.monogram}, bytes=${result.totalBytes}`,
    );
    console.log(`Output: ${OUT_DIR}`);

    const overflow = result.details.filter((d) => d.bytes > 5 * 1024);
    if (overflow.length > 0) {
      console.warn(
        `WARN: ${overflow.length} SVG(s) exceed 5KB:`,
        overflow.map((d) => `${d.slug}=${d.bytes}b`).join(', '),
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('FAILED', err);
    process.exit(1);
  });
}
