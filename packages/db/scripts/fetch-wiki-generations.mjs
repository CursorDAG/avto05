#!/usr/bin/env node
/**
 * Дозаполнение generations.csv поколениями моделей, у которых их нет.
 *
 * Источник — en.wikipedia.org (CC BY-SA 4.0, см. packages/db/data/SOURCES.md).
 * Скрипт не выдумывает годы: поколения извлекаются только из структуры статьи
 * (заголовки разделов, поле production в инфобоксе). Модели, для которых
 * поколения не удалось извлечь, попадают в отчёт как skipped с причиной.
 *
 * Usage:
 *   node packages/db/scripts/fetch-wiki-generations.mjs            # dry-run: отчёт без записи
 *   node packages/db/scripts/fetch-wiki-generations.mjs --write    # дописать строки в data/generations.csv
 *   node packages/db/scripts/fetch-wiki-generations.mjs --refresh  # перекачать wikitext
 *   node packages/db/scripts/fetch-wiki-generations.mjs --model=toyota/avensis,bmw/m3
 *
 * Кэш wikitext: node_modules/.cache/avto05-wiki/pages.json (перекачивается с --refresh).
 * Отчёт о покрытии/пропусках: node_modules/.cache/avto05-wiki/report.json.
 *
 * Годы не выдумываются: берутся из заголовков разделов, поля production инфобокса
 * и заголовков соседних поколений. Дополнительно поколения обрезаются по
 * year_start/year_end из models.csv (тот же Wikipedia-источник) — это отсекает
 * поколения чужих/предыдущих нейплейтов на общих страницах и рыночные варианты.
 * Страницы, для которых автоматический разбор ненадёжен, перечислены в MANUAL_SKIP.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const CACHE_DIR = path.join(process.cwd(), 'node_modules', '.cache', 'avto05-wiki');
const CACHE_FILE = path.join(CACHE_DIR, 'pages.json');
const REPORT_FILE = path.join(CACHE_DIR, 'report.json');

const API = 'https://en.wikipedia.org/w/api.php';
const USER_AGENT = 'Avto05-catalog-curator/1.0 (catalog data curation; https://avto05.ru)';
const MIN_YEAR = 1930;
const CURRENT_YEAR = new Date().getFullYear();
const MAX_YEAR = CURRENT_YEAR + 1;

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (c !== '\r') {
      field += c;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function csvLine(fields) {
  return fields
    .map((value) => {
      const s = String(value ?? '');
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    })
    .join(',');
}

function readTable(file) {
  const raw = fs.readFileSync(path.join(DATA_DIR, file), 'utf8');
  const rows = parseCsv(raw);
  const header = rows[0];
  return rows
    .slice(1)
    .filter((r) => r.some((v) => v !== ''))
    .map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

function loadCatalog() {
  const models = readTable('models.csv');
  const generations = readTable('generations.csv');
  return { models, generations };
}

// ---------------------------------------------------------------------------
// Wikipedia wikitext
// ---------------------------------------------------------------------------

function wikiTitleFromUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.host !== 'en.wikipedia.org') return null;
    const m = /^\/wiki\/(.+)$/.exec(parsed.pathname);
    if (!m) return null;
    return decodeURIComponent(m[1]).replace(/_/g, ' ');
  } catch {
    return null;
  }
}

function loadCache() {
  if (!fs.existsSync(CACHE_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function saveCache(cache) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache));
}

async function fetchBatch(titles) {
  const params = new URLSearchParams({
    action: 'query',
    prop: 'revisions',
    rvprop: 'content',
    rvslots: 'main',
    format: 'json',
    formatversion: '2',
    redirects: '1',
    titles: titles.join('|'),
  });
  const res = await fetch(API + '?' + params.toString(), {
    headers: { 'User-Agent': USER_AGENT, 'Accept-Encoding': 'gzip' },
  });
  if (!res.ok) throw new Error('Wikipedia API HTTP ' + res.status);
  const json = await res.json();
  const byTitle = new Map();
  for (const page of json?.query?.pages ?? []) {
    byTitle.set(page.title, {
      title: page.title,
      missing: page.missing === true,
      content: page.revisions?.[0]?.slots?.main?.content ?? '',
    });
  }
  const result = {};
  for (const redirect of json?.query?.redirects ?? []) {
    const target = byTitle.get(redirect.to);
    if (target) result[redirect.from] = target;
  }
  for (const normalized of json?.query?.normalized ?? []) {
    const target = byTitle.get(normalized.to);
    if (target) result[normalized.from] = target;
  }
  for (const title of titles) {
    if (!result[title] && byTitle.has(title)) result[title] = byTitle.get(title);
  }
  return result;
}

async function getWikitext(titles, { refresh = false, log = console.log } = {}) {
  const cache = refresh ? {} : loadCache();
  const need = [...new Set(titles)].filter((t) => !cache[t]);
  for (let i = 0; i < need.length; i += 50) {
    const batch = need.slice(i, i + 50);
    try {
      const result = await fetchBatch(batch);
      for (const title of batch) {
        cache[title] = result[title] ?? { title, missing: true, content: '' };
      }
      log('  wikipedia: fetched ' + Math.min(i + 50, need.length) + '/' + need.length + ' titles');
    } catch (error) {
      log(
        '  wikipedia: batch failed (' + error.message + '), skipping ' + batch.length + ' titles',
      );
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (need.length > 0) saveCache(cache);
  return cache;
}

// ---------------------------------------------------------------------------
// Wikitext helpers
// ---------------------------------------------------------------------------

function stripRefs(text) {
  let out = text;
  out = out.replace(/<!--[\s\S]*?-->/g, ' ');
  out = out.replace(/<ref[^>]*\/>/gi, ' ');
  out = out.replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, ' ');
  out = out.replace(/<br\s*\/?>/gi, ' ');
  out = out.replace(/<\/?[a-z][^>]*>/gi, ' ');
  out = out.replace(/&ndash;|&mdash;/g, '-');
  out = out.replace(/&nbsp;/g, ' ');
  out = out.replace(/&amp;/g, '&');
  return out;
}

function flattenTemplates(text) {
  let out = text;
  for (let i = 0; i < 6; i += 1) {
    const next = out.replace(/\{\{[^{}]*\}\}/g, (m) => ' ' + m.replace(/[{}|]/g, ' ') + ' ');
    if (next === out) break;
    out = next;
  }
  return out;
}

function plainText(text) {
  let out = stripRefs(text);
  out = out.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1');
  out = out.replace(/\[(?:https?:)?\/\/[^\s\]]+\s*([^\]]*)\]/g, '$1');
  out = out.replace(/'''?/g, '');
  out = flattenTemplates(out);
  out = out.replace(/[{}]/g, ' ');
  return out.replace(/\s+/g, ' ').trim();
}

function headingText(line) {
  const m = /^(={2,6})\s*(.*?)\s*\1(?:\s*<!--.*?-->)?\s*$/.exec(line);
  if (!m) return null;
  const level = m[1].length;
  let text = m[2];
  text = text.replace(/<span[^>]*><\/span>/g, '');
  text = text.replace(/<span[^>]*>([\s\S]*?)<\/span>/g, '$1');
  text = text.replace(/<[^>]+>/g, '');
  text = text.replace(/\{\{[^{}]*\}\}/g, '');
  text = text.replace(/''+/g, '');
  text = text.replace(/&nbsp;/g, ' ').replace(/&ndash;|&mdash;/g, '-');
  text = text.replace(/\s+/g, ' ').trim();
  return { level, text };
}

function getHeadings(content) {
  const headings = [];
  content.split(/\r?\n/).forEach((line, index) => {
    const h = headingText(line);
    if (h) headings.push({ ...h, line: index });
  });
  return headings;
}

function getSections(content) {
  const lines = content.split(/\r?\n/);
  const headings = getHeadings(content);
  const sections = [];
  const stack = [];
  for (let i = 0; i < headings.length; i += 1) {
    const h = headings[i];
    while (stack.length > 0 && stack[stack.length - 1].level >= h.level) stack.pop();
    if (h.level >= 2 && h.level <= 4) {
      let endLine = lines.length;
      for (let j = i + 1; j < headings.length; j += 1) {
        if (headings[j].level <= h.level) {
          endLine = headings[j].line;
          break;
        }
      }
      sections.push({
        level: h.level,
        heading: h.text,
        line: h.line,
        body: lines.slice(h.line + 1, endLine).join('\n'),
        ancestors: stack.map((entry) => entry.text),
      });
    }
    if (h.level >= 2 && h.level <= 4) stack.push({ level: h.level, text: h.text });
  }
  return sections;
}

function braceDelta(text) {
  return (text.match(/\{\{/g)?.length ?? 0) - (text.match(/\}\}/g)?.length ?? 0);
}

function refDelta(text) {
  const opened = (text.match(/<ref(?:\s[^>]*)?>/gi) ?? []).length;
  const selfClosed = (text.match(/<ref[^>]*\/>/gi) ?? []).length;
  const closed = (text.match(/<\/ref>/gi) ?? []).length;
  return opened - selfClosed - closed;
}

function productionFields(content) {
  const lines = content.split(/\r?\n/);
  const fields = [];
  for (let i = 0; i < lines.length; i += 1) {
    const m = /^\s*\|\s*(production|model_years|prod_years)\s*=\s*(.*)$/i.exec(lines[i]);
    if (!m) continue;
    const parts = [m[2]];
    let depth = braceDelta(m[2]);
    let refs = refDelta(m[2]);
    let j = i + 1;
    while (j < lines.length && j < i + 40) {
      const next = lines[j];
      const startsParam = /^\s*\|\s*[a-z][a-z0-9_]*(?:\s*=|\s*$)/i.test(next);
      if (startsParam && depth <= 0 && refs <= 0) break;
      parts.push(next);
      depth += braceDelta(next);
      refs += refDelta(next);
      j += 1;
    }
    fields.push({ value: parts.join('\n'), line: i });
    i = j - 1;
  }
  return fields;
}

function parseProductionYears(rawValue) {
  const text = plainText(rawValue).replace(/[\u2013\u2014]/g, '-');
  const years = [...text.matchAll(/\b(19[3-9]\d|20[0-3]\d)\b/g)].map((m) => Number(m[1]));
  const ranges = [
    ...text.matchAll(
      /\b((?:19[3-9]\d|20[0-3]\d))\s*(?:[A-Z][a-z]+\.?)?\s*-\s*(?:[A-Z][a-z]+\.?\s*)?((?:19[3-9]\d|20[0-3]\d)|present)\b/gi,
    ),
  ].map((m) => ({ start: Number(m[1]), end: /present/i.test(m[2]) ? null : Number(m[2]) }));
  const present = /\bpresent\b/i.test(text);
  const start = years.length > 0 ? Math.min(...years) : null;
  const end = years.length > 0 ? Math.max(...years) : null;
  return { years, ranges, present, start, end, text };
}

// ---------------------------------------------------------------------------
// Generation extraction
// ---------------------------------------------------------------------------

const ORDINALS = [
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
  'eleventh',
  'twelfth',
  'thirteenth',
  'fourteenth',
  'fifteenth',
  'sixteenth',
  'seventeenth',
];
const GEN_WORD_RE = new RegExp('\\b(' + ORDINALS.join('|') + ')\\s+generation\\b', 'i');

const NON_GENERATION_RE = new RegExp(
  '\\b(' +
    [
      'facelift',
      'facelifts',
      'concept',
      'concepts',
      'concept car',
      'concept cars',
      'showcar',
      'show car',
      'special edition',
      'special editions',
      'edition',
      'editions',
      'anniversary',
      'tribute',
      'motorsport',
      'motorsports',
      'racing',
      'race',
      'races',
      'sales',
      'production',
      'manufacturing',
      'assembly',
      'recall',
      'recalls',
      'safety',
      'crash',
      'specifications',
      'specification',
      'specs',
      'technical',
      'technology',
      'engines?',
      'engine',
      'transmission',
      'interior',
      'exterior',
      'chassis',
      'platform',
      'platforms',
      'design',
      'features?',
      'equipment',
      'markets?',
      'launch',
      'launches',
      'development',
      'reception',
      'reviews?',
      'awards?',
      'legacy',
      'gallery',
      'references',
      'notes?',
      'see also',
      'external links',
      'bibliography',
      'further reading',
      'marketing',
      'trims?',
      'trim levels',
      'models?',
      'variants?',
      'history',
      'overview',
      'successor',
      'naming',
      'name',
      'discontinuation',
      'discontinued',
      'update',
      'updates',
      'refresh',
      'model year',
      'model years',
      'body style',
      'powertrain',
      'performance',
      'dimensions',
      'electric version',
      'hybrid',
      'plug-in',
      'prices?',
      'pricing',
      'worldwide',
      'global',
      'europe',
      'north america',
      'japan',
      'china',
      'australia',
      'russia',
      'india',
      'brazil',
      'united kingdom',
      'market',
      'countries',
      'competitors',
      'comparison',
      'derivatives',
      'modifications',
      'usage',
      'users',
      'see',
      'notes',
      'conversion',
      'conversions',
      'coachwork',
      'safety by modern standards',
      'prototype',
      'one-off',
      'one-offs',
      'limited editions?',
      'final edition',
      'trim',
      'lineup',
      'range',
      'nomenclature',
    ].join('|') +
    ')\\b',
  'i',
);

const CODE_HEADING_RE =
  /\b(19[3-9]\d|20[0-3]\d)(?:\s*[-\u2013]\s*((?:19[3-9]\d|20[0-3]\d)|present))?\b/i;

function firstYear(text) {
  const m = /\b(19[3-9]\d|20[0-3]\d)\b/.exec(text);
  return m ? Number(m[1]) : null;
}

function yearRangeInHeading(heading) {
  const text = heading.replace(/[\u2013\u2014]/g, '-');
  const m = /\b((?:19[3-9]\d|20[0-3]\d))\s*-\s*((?:19[3-9]\d|20[0-3]\d)|present)\b/i.exec(text);
  if (!m) return null;
  return { start: Number(m[1]), end: /present/i.test(m[2]) ? null : Number(m[2]) };
}

const ROMAN_OR_LETTER_SUFFIX_RE = /(?:\s)([A-Z]|I{1,3}|IV|V|VI{1,3}|IX|X)$/;

const ORDINAL_TO_MK = new Map(ORDINALS.map((ordinal, index) => [ordinal, 'Mk' + (index + 1)]));

function extractCodeName(heading) {
  const mk = /\bMk\s*(\d+)\b/i.exec(heading);
  if (mk) return 'Mk' + mk[1];

  const shortCode = /^([A-Z]{2,3})\s*\(/.exec(heading);
  if (shortCode) return shortCode[1];

  // Код платформы/кузова в скобках: (T220; 1997), (C1; 1953-1962), (AM115), (J13; 2012), (XP10/XP20; 1999)
  const parens = [...heading.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]);
  for (const inside of parens) {
    const cleaned = inside
      .replace(/\b(?:19|20)\d{2}\s*(?:s|es)?\b/gi, ' ')
      .replace(/\bpresent\b/gi, ' ')
      .replace(/\b(?:from|since|until|to|and)\b/gi, ' ')
      .replace(/[;:,]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned === '') continue;
    const tokens = cleaned.split(/\s+/);
    const codeTokens = tokens.filter(
      (t) => /^[A-Za-z0-9][A-Za-z0-9/.-]*$/.test(t) && /[A-Za-z]/.test(t) && t.length <= 18,
    );
    const looksLikeCodes =
      codeTokens.length > 0 &&
      codeTokens.every((t) => (/[A-Z]/.test(t) && /[0-9]/.test(t)) || /^(Mk|Mark)/i.test(t));
    if (looksLikeCodes) {
      const joined = codeTokens.join('/');
      if (/^[A-Za-z0-9][A-Za-z0-9/.-]{0,23}$/.test(joined)) return joined;
    }
    // Короткий буквенный код без цифр: (GB; 2018), (LJL; 2020), (BF; 2019)
    if (/^[A-Z]{2,4}$/.test(cleaned)) return cleaned;
  }

  // Код после тире в заголовке поколения: "First generation - NA (1989-1997)"
  if (GEN_WORD_RE.test(heading)) {
    const dashCode = /[\u2013\u2014-]\s*([A-Za-z0-9]{1,6})\s*(?:\(|$)/.exec(heading);
    if (dashCode && /[A-Za-z]/.test(dashCode[1])) return dashCode[1];
  }

  // Ведущий код: T1 (1950), B1 (1972-1978), E30 generation, VAZ-2108 (1984), W198 and W121
  const lead = /^([A-Z][A-Za-z]{0,3}[-\/]?\d{1,4}[A-Za-z0-9]*(?:[\/-][A-Za-z0-9]+)?)\b/.exec(
    heading,
  );
  if (lead && /[A-Z]/.test(lead[1]) && /[0-9]/.test(lead[1])) return lead[1];

  // Буквенный/римский суффикс: "Vectra A", "Quattroporte IV"
  const suffix = ROMAN_OR_LETTER_SUFFIX_RE.exec(heading);
  if (suffix) return suffix[1];

  return null;
}

function extractGenerationName(heading, index) {
  const code = extractCodeName(heading);
  if (code) return code;
  for (const ordinal of ORDINALS) {
    if (new RegExp('\\b' + ordinal + '\\s+generation\\b', 'i').test(heading)) {
      return ORDINAL_TO_MK.get(ordinal) ?? 'Mk' + (index + 1);
    }
  }
  return 'Mk' + (index + 1);
}

const BLOCKED_ANCESTOR_RE = new RegExp(
  '\\b(' +
    [
      'concepts?',
      'concept cars?',
      'special editions?',
      'editions?',
      'facelifts?',
      'facelift',
      'racing',
      'motorsport',
      'motorsports',
      'sales',
      'marketing',
      'awards?',
      'gallery',
      'references',
      'notes',
      'see also',
      'external links',
      'bibliography',
      'further reading',
      'safety',
      'engines?',
      'specifications?',
      'powertrain',
      'transmission',
      'interior',
      'exterior',
      'chassis',
      'platforms?',
      'performance',
      'reliability',
      'recalls?',
      'markets?',
      'model year',
      'model years',
      'annual improvements',
      'updates?',
      'variants?',
      'trims?',
      'trim levels',
      'design',
      'technology',
      'equipment',
      'features?',
      'assembly',
      'manufacturing',
      'usage',
      'modifications',
      'derivatives',
      'prototypes?',
      'one-offs?',
      'limited editions?',
      'final edition',
      'conversions?',
      'competitors',
      'comparison',
      'dimensions',
      'prices?',
      'pricing',
      'discontinuation',
      'successor',
      'naming',
      'name',
      'history',
      'overview',
      'development',
      'launch',
      'models?',
      'nameplate usage',
    ].join('|') +
    ')\\b',
  'i',
);

const STRONG_BLOCKED_ANCESTOR_RE = new RegExp(
  '\\b(' +
    [
      'trims?',
      'trim levels',
      'variants?',
      'special editions?',
      'editions?',
      'facelifts?',
      'facelift',
      'model years?',
      'annual improvements',
      'updates?',
      'safety',
      'engines?',
      'powertrain',
      'specifications?',
      'interior',
      'exterior',
      'chassis',
      'gallery',
      'references',
      'notes',
      'see also',
      'external links',
      'sales',
      'marketing',
      'awards?',
      'markets?',
      'motorsport',
      'motorsports',
      'racing',
      'design',
      'technology',
      'performance',
      'equipment',
      'features?',
      'assembly',
      'manufacturing',
      'modifications',
      'derivatives',
      'nameplate use',
      'nameplate usage',
      'limited production models',
      'predecessors?',
      'body styles?',
    ].join('|') +
    ')\\b',
  'i',
);

function meaningfulHeadingText(heading) {
  return heading
    .replace(/\b(?:19|20)\d{2}\b/g, ' ')
    .replace(/\b(to|and|from|since|until|present|the|of)\b/gi, ' ')
    .replace(/[^A-Za-z]/g, '');
}

function firstBodyYear(text) {
  const head = text.slice(0, 1500);
  for (const match of head.matchAll(/\b(19[3-9]\d|20[0-3]\d)\b/g)) {
    const year = Number(match[1]);
    if (year >= MIN_YEAR && year <= CURRENT_YEAR) return year;
  }
  return null;
}

function collectCandidates(content, model) {
  const sections = getSections(content);
  const candidates = [];
  for (const section of sections) {
    const heading = section.heading;
    const genWord = GEN_WORD_RE.test(heading);
    const yearsInHeading = firstYear(heading) !== null;

    if (genWord) {
      if (section.ancestors.some((ancestor) => STRONG_BLOCKED_ANCESTOR_RE.test(ancestor))) continue;
    } else {
      if (NON_GENERATION_RE.test(heading)) continue;
      if (!yearsInHeading) continue;
      if (meaningfulHeadingText(heading).length < 1) continue;
      const modelName = String(model.name ?? '').trim();
      if (modelName.length > 1 && heading.toLowerCase().startsWith(modelName.toLowerCase())) {
        const rest = heading.slice(modelName.length).trim();
        if (
          rest.startsWith('/') ||
          /^(plus|pro|max|l|x|up|ev|dm-i|ultra|sport|gt|gts|cross|coupe|convertible|cabrio|roadster|touring|variant|allspace|alltrack|allroad)\b/i.test(
            rest,
          )
        )
          continue;
      }
      const hasCodeName = extractCodeName(heading) !== null;
      const blockedAncestor = section.ancestors.find((ancestor) =>
        BLOCKED_ANCESTOR_RE.test(ancestor),
      );
      const ancestorAllowsCodeList =
        blockedAncestor &&
        /^(models?|generations?|history|overview)$/i.test(blockedAncestor.trim());
      if (blockedAncestor && !(hasCodeName && ancestorAllowsCodeList)) continue;
      const parent = section.ancestors[section.ancestors.length - 1];
      if (parent && candidates.some((candidate) => candidate.heading === parent)) continue;
    }

    let start = firstYear(heading);
    let headingEnd = null;
    const range = yearRangeInHeading(heading);
    if (range) {
      start = range.start;
      headingEnd = range.end;
    }

    const sectionProdField = productionFields(section.body)[0];
    const sectionProd = sectionProdField ? parseProductionYears(sectionProdField.value) : null;
    if (start === null && genWord && sectionProd && sectionProd.start !== null)
      start = sectionProd.start;
    if (start === null && genWord) start = firstBodyYear(section.body);
    if (start === null) continue;

    const sectionMatches =
      Boolean(sectionProd) &&
      sectionProd.start !== null &&
      Math.abs(sectionProd.start - start) <= 1;
    const sectionEnd =
      sectionMatches && !sectionProd.present && sectionProd.end !== null && sectionProd.end >= start
        ? sectionProd.end
        : null;

    if (start < MIN_YEAR || start > CURRENT_YEAR) continue;

    candidates.push({
      level: section.level,
      heading,
      genWord,
      start,
      headingEnd,
      sectionEnd,
      sectionPresent: Boolean(sectionMatches && sectionProd.present),
      bodyLength: section.body.length,
      body: section.body,
    });
  }
  return candidates;
}

function bestLevelGroup(candidates) {
  const byLevel = new Map();
  for (const candidate of candidates) {
    if (!byLevel.has(candidate.level)) byLevel.set(candidate.level, []);
    byLevel.get(candidate.level).push(candidate);
  }
  let best = [];
  for (const [, group] of [...byLevel.entries()].sort((a, b) => a[0] - b[0])) {
    if (group.length > best.length) best = group;
  }
  return best;
}

function pickChain(candidates) {
  const genWord = candidates.filter((candidate) => candidate.genWord);
  const nonGen = candidates.filter((candidate) => !candidate.genWord);

  if (genWord.length > 0) {
    const base = bestLevelGroup(genWord);
    const baseLevel = base[0]?.level ?? 99;
    const firstBaseStart =
      base.length > 0 ? Math.min(...base.map((candidate) => candidate.start)) : Infinity;
    const lastBaseStart =
      base.length > 0 ? Math.max(...base.map((candidate) => candidate.start)) : -Infinity;
    const extras = nonGen.filter(
      (candidate) =>
        candidate.level <= baseLevel &&
        extractCodeName(candidate.heading) !== null &&
        (candidate.start < firstBaseStart ||
          (base.length === 1 && candidate.start > lastBaseStart)),
    );
    const merged = dedupeByStart([...base, ...extras].sort((a, b) => a.start - b.start));
    if (merged.length >= 2 || (merged.length === 1 && base.length === 1)) return merged;
    return null;
  }

  const group = bestLevelGroup(nonGen);
  if (group.length >= 2) return dedupeByStart([...group].sort((a, b) => a.start - b.start));
  return null;
}

function dedupeByStart(sorted) {
  const unique = [];
  for (const candidate of sorted) {
    if (unique.length > 0 && candidate.start === unique[unique.length - 1].start) continue;
    if (unique.length > 0 && candidate.start < unique[unique.length - 1].start) continue;
    unique.push(candidate);
  }
  return unique;
}

function pageProduction(content, sections) {
  const firstHeadingLine =
    sections.length > 0 ? Math.min(...sections.map((s) => s.line)) : Number.MAX_SAFE_INTEGER;
  const fields = productionFields(content);
  const pageFields = fields.filter((f) => f.line < firstHeadingLine);
  const chosen = pageFields.length > 0 ? pageFields[0] : (fields[0] ?? null);
  return chosen ? { raw: chosen.value, parsed: parseProductionYears(chosen.value) } : null;
}

// Страницы, которые не удаётся однозначно сопоставить с одной моделью каталога.
// Причины фиксируются в отчёте; годы на этих страницах есть, но автоматический
// разбор дал бы неверную атрибуцию поколений.
const MANUAL_SKIP = new Map([
  ['Audi e-tron', 'обзор семейства e-tron — не страница одной модели'],
  ['Ford Ranger', 'обзорная страница поколений Ranger, данные на отдельных статьях'],
  [
    'Land Rover Defender',
    'статья описывает Defender L316 (1983-2016); Defender L663 — отдельная статья',
  ],
  ['GAZ Volga', 'страница описывает линейку GAZ-21/24/3102/3110 без однозначных границ поколений'],
  [
    'Porsche 911',
    'поколения разнесены по разделам Air-cooled/Water-cooled engines, автоматический разбор ненадёжен',
  ],
  [
    'Volkswagen New Beetle',
    'страница описывает только New Beetle (1997-2011); поколение A5 (2011-2019) — отдельная статья',
  ],
  [
    'Nissan Terrano',
    'статья редиректит на Nissan Pathfinder: поколения Terrano не выделены, R51/R52 к Terrano не относятся',
  ],
  [
    'BMW 2 Series',
    'несколько параллельных линеек кузова (Coupé / Active Tourer / Gran Coupé) — однозначный выбор невозможен',
  ],
  [
    'Land Rover Discovery',
    'заголовки статей объединяют по два поколения (1-2 и 3-4) — автоматическое разделение невозможно',
  ],
]);

function isDisambiguation(content) {
  if (/\{\{\s*(SIA|sIA|sia|disambig|disambiguation|set index article)/i.test(content)) return true;
  if (/\bmay refer to\b/i.test(content)) return true;
  if (
    content.length < 5000 &&
    /\b(can refer to|is an? automobile nameplate|nameplate used by)\b/i.test(content)
  )
    return true;
  const intro = content.slice(0, 2500);
  if (/\bnameplate consists of\b/i.test(intro)) return true;
  return false;
}

function applyModelWindow(rows, model) {
  const modelStart = Number(model.year_start);
  const modelEnd = model.year_end ? Number(model.year_end) : null;
  const windowed = [];
  for (const row of rows) {
    let start = row.year_start;
    let end = row.year_end;
    let current = row.is_current;
    if (end !== null && end < modelStart - 1) continue;
    if (start < modelStart - 2 && end !== null && end <= modelStart + 2) continue;
    if (modelEnd !== null && start > modelEnd) continue;
    if (start < modelStart) start = modelStart;
    if (current && modelEnd !== null) {
      current = false;
      end = modelEnd;
    } else if (end !== null && modelEnd !== null && end > modelEnd) {
      end = modelEnd;
    }
    if (end !== null && end <= start) continue;
    if (current) end = null;
    windowed.push({ name: row.name, year_start: start, year_end: end, is_current: current });
  }
  return windowed;
}

function extractGenerations(content, model) {
  const sections = getSections(content);
  const pageProd = pageProduction(content, sections);
  const candidates = collectCandidates(content, model);
  let chain = pickChain(candidates);

  if (chain && pageProd && !pageProd.parsed.present && pageProd.parsed.end !== null) {
    while (chain.length > 1 && chain[chain.length - 1].start >= pageProd.parsed.end + 1)
      chain.pop();
  }

  if (!chain) {
    // Одиночное поколение: из поля production в инфобоксе
    if (!pageProd || pageProd.parsed.start === null) {
      return { rows: [], reason: 'no generation sections or production field' };
    }
    const start = pageProd.parsed.start;
    const end = pageProd.parsed.present ? null : pageProd.parsed.end;
    if (start < MIN_YEAR || start > CURRENT_YEAR)
      return { rows: [], reason: 'production year out of range' };
    if (end !== null && end < start) return { rows: [], reason: 'production range invalid' };
    const windowed = applyModelWindow(
      [{ name: 'Mk1', year_start: start, year_end: end, is_current: end === null }],
      model,
    );
    if (windowed.length === 0)
      return { rows: [], reason: 'production range outside models.csv window' };
    return { rows: windowed, single: true, pageProd };
  }

  const pageCurrent = Boolean(pageProd && pageProd.parsed.present);
  const rows = [];
  const usedNames = new Set();
  for (let i = 0; i < chain.length; i += 1) {
    const candidate = chain[i];
    let name = extractGenerationName(candidate.heading, i);
    if (usedNames.has(name.toLowerCase())) name = 'Mk' + (i + 1);
    usedNames.add(name.toLowerCase());
    const isLast = i === chain.length - 1;
    let yearEnd = candidate.headingEnd;
    let isCurrent = false;

    if (isLast) {
      if (yearEnd !== null) {
        isCurrent = false;
      } else if (candidate.sectionPresent || pageCurrent) {
        isCurrent = true;
      } else {
        if (
          pageProd &&
          pageProd.parsed.end !== null &&
          pageProd.parsed.end >= candidate.start - 1
        ) {
          yearEnd = pageProd.parsed.end;
        }
        if (yearEnd === null && candidate.sectionEnd !== null) yearEnd = candidate.sectionEnd;
        if (yearEnd === null && model.year_end) yearEnd = Number(model.year_end);
        if (yearEnd === null)
          return { rows: [], reason: 'cannot determine whether the last generation is current' };
        if (yearEnd <= candidate.start)
          return { rows: [], reason: 'last generation end is not after its start' };
      }
    } else {
      const nextStart = chain[i + 1].start;
      if (
        yearEnd === null &&
        candidate.sectionEnd !== null &&
        candidate.sectionEnd > candidate.start
      ) {
        yearEnd = candidate.sectionEnd;
      }
      if (yearEnd === null) {
        const gapRange = (pageProd?.parsed.ranges ?? []).find(
          (range) =>
            range.end !== null &&
            range.start <= candidate.start &&
            range.end < nextStart - 1 &&
            range.end > candidate.start,
        );
        if (gapRange) yearEnd = gapRange.end;
      }
      if (yearEnd === null) yearEnd = nextStart;
      if (yearEnd > nextStart) yearEnd = nextStart;
      if (yearEnd <= candidate.start) yearEnd = nextStart > candidate.start ? nextStart : null;
    }

    rows.push({ name, year_start: candidate.start, year_end: yearEnd, is_current: isCurrent });
  }

  const windowed = applyModelWindow(rows, model);
  if (windowed.length === 0)
    return { rows: [], reason: 'generations outside models.csv production window' };
  return { rows: windowed, pageProd };
}

// ---------------------------------------------------------------------------
// Build + validate rows
// ---------------------------------------------------------------------------

function normalizeRows(model, extracted, usedPages) {
  const rows = [];
  const seen = new Set();
  for (const raw of extracted) {
    const name = String(raw.name ?? '').trim();
    if (!name) continue;
    if (seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const yearStart = Number(raw.year_start);
    let yearEnd =
      raw.year_end === null || raw.year_end === undefined || raw.year_end === ''
        ? ''
        : Number(raw.year_end);
    let isCurrent = Boolean(raw.is_current);
    if (isCurrent) yearEnd = '';
    if (yearEnd === '') {
      isCurrent = isCurrent || false;
    }
    if (yearEnd !== '' && yearEnd <= yearStart) {
      yearEnd = '';
      isCurrent = isCurrent || raw.is_current;
    }
    rows.push({
      brand_slug: model.brand_slug,
      model_slug: model.slug,
      name,
      year_start: String(yearStart),
      year_end: yearEnd === '' ? '' : String(yearEnd),
      is_current: String(isCurrent),
      source_url: model.source_url,
    });
  }
  return rows;
}

function validateRow(row) {
  if (!row.name) return 'empty name';
  const ys = Number(row.year_start);
  const ye = row.year_end === '' ? null : Number(row.year_end);
  if (!Number.isInteger(ys) || ys < MIN_YEAR || ys > CURRENT_YEAR) return 'year_start out of range';
  if (ye !== null) {
    if (!Number.isInteger(ye) || ye < MIN_YEAR || ye > MAX_YEAR) return 'year_end out of range';
    if (ye < ys) return 'year_end < year_start';
  }
  if (row.is_current === 'true' && ye !== null) return 'is_current=true with year_end';
  if (!/^https?:\/\//.test(row.source_url)) return 'invalid source_url';
  return null;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function argSet(argv) {
  const flags = new Set(argv.filter((a) => a.startsWith('--')));
  const modelArg = argv.find((a) => a.startsWith('--model='));
  return { flags, modelFilter: modelArg ? modelArg.slice('--model='.length).split(',') : null };
}

async function main() {
  const { flags, modelFilter } = argSet(process.argv.slice(2));
  const refresh = flags.has('--refresh');
  const write = flags.has('--write');
  const verbose = flags.has('--verbose');

  const { models, generations } = loadCatalog();
  const coveredModels = new Set(generations.map((g) => g.brand_slug + '/' + g.model_slug));
  let missing = models.filter((m) => !coveredModels.has(m.brand_slug + '/' + m.slug));
  if (modelFilter) {
    const wanted = new Set(modelFilter);
    missing = missing.filter((m) => wanted.has(m.brand_slug + '/' + m.slug));
  }

  console.log(
    '[wiki-generations] models: ' +
      models.length +
      ', generations: ' +
      generations.length +
      ', missing models: ' +
      missing.length,
  );

  // unique pages
  const titleByModel = new Map();
  const titles = [];
  for (const model of missing) {
    const title = wikiTitleFromUrl(model.source_url);
    titleByModel.set(model.brand_slug + '/' + model.slug, title);
    if (title && !titles.includes(title)) titles.push(title);
  }
  console.log('[wiki-generations] unique wikipedia pages: ' + titles.length);

  const cache = await getWikitext(titles, { refresh, log: console.log });

  const existingKeys = new Set(
    generations.map((g) => g.brand_slug + '/' + g.model_slug + '/' + g.name),
  );
  const covered = [];
  const skipped = [];
  const warnings = [];
  const newRows = [];

  for (const model of missing) {
    const key = model.brand_slug + '/' + model.slug;
    const title = titleByModel.get(key);
    if (!title) {
      skipped.push({
        model: key,
        page: null,
        reason: 'source_url is not an en.wikipedia.org article',
      });
      continue;
    }
    const page = cache[title];
    if (!page || page.missing || !page.content) {
      skipped.push({ model: key, page: title, reason: 'wikipedia page not found' });
      continue;
    }
    if (MANUAL_SKIP.has(title)) {
      skipped.push({ model: key, page: title, reason: 'manual skip: ' + MANUAL_SKIP.get(title) });
      continue;
    }
    if (isDisambiguation(page.content)) {
      skipped.push({
        model: key,
        page: title,
        reason: 'wikipedia page is a disambiguation/nameplate page',
      });
      continue;
    }

    let extracted;
    try {
      extracted = extractGenerations(page.content, model);
    } catch (error) {
      skipped.push({ model: key, page: title, reason: 'parse error: ' + error.message });
      continue;
    }
    if (!extracted.rows || extracted.rows.length === 0) {
      skipped.push({
        model: key,
        page: title,
        reason: extracted.reason ?? 'no generations extracted',
      });
      continue;
    }

    const rows = normalizeRows(model, extracted.rows, title);
    const validRows = [];
    for (const row of rows) {
      const issue = validateRow(row);
      if (issue) {
        warnings.push({ model: key, page: title, name: row.name, issue });
        continue;
      }
      const rowKey = key + '/' + row.name;
      if (existingKeys.has(rowKey)) {
        warnings.push({
          model: key,
          page: title,
          name: row.name,
          issue: 'duplicate with existing generation',
        });
        continue;
      }
      validRows.push(row);
    }
    if (validRows.length === 0) {
      skipped.push({ model: key, page: title, reason: 'all extracted rows failed validation' });
      continue;
    }
    const lastRow = validRows[validRows.length - 1];
    if (
      model.year_end &&
      lastRow.year_end !== '' &&
      Math.abs(Number(lastRow.year_end) - Number(model.year_end)) > 2
    ) {
      warnings.push({
        model: key,
        page: title,
        name: lastRow.name,
        issue: 'last year_end ' + lastRow.year_end + ' != models.csv year_end ' + model.year_end,
      });
    }
    if (model.year_end && lastRow.year_end === '') {
      warnings.push({
        model: key,
        page: title,
        name: lastRow.name,
        issue: 'current generation, but models.csv year_end=' + model.year_end,
      });
    }
    if (validRows.length > 1) {
      const firstRow = validRows[0];
      if (Number(firstRow.year_start) > Number(model.year_start) + 1) {
        warnings.push({
          model: key,
          page: title,
          name: firstRow.name,
          issue: 'first generation starts after models.csv year_start ' + model.year_start,
        });
      }
    }
    for (const row of validRows) newRows.push(row);
    covered.push({ model: key, page: title, rows: validRows });
    if (verbose) {
      console.log('  ' + key + ' [' + title + ']');
      for (const row of validRows)
        console.log('    ' + row.name + ' ' + row.year_start + '-' + (row.year_end || 'present'));
    }
  }

  // Сводка
  const skippedByReason = {};
  for (const s of skipped) skippedByReason[s.reason] = (skippedByReason[s.reason] ?? 0) + 1;
  console.log(
    '\n[wiki-generations] covered models: ' +
      covered.length +
      ', skipped: ' +
      skipped.length +
      ', new rows: ' +
      newRows.length +
      ', warnings: ' +
      warnings.length,
  );
  for (const [reason, count] of Object.entries(skippedByReason).sort((a, b) => b[1] - a[1])) {
    console.log('  skipped reason (' + count + '): ' + reason);
  }
  console.log('  models with warnings: ' + new Set(warnings.map((w) => w.model)).size);
  for (const w of warnings.slice(0, 40))
    console.log('  WARN ' + w.model + ' / ' + w.name + ': ' + w.issue);
  if (warnings.length > 40)
    console.log('  ... ' + (warnings.length - 40) + ' more warnings in report.json');

  const report = {
    generatedAt: new Date().toISOString(),
    modelsTotal: models.length,
    missingModels: missing.length,
    pages: titles.length,
    covered,
    skipped,
    warnings,
    newRows,
  };
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(REPORT_FILE, JSON.stringify(report, null, 2));
  console.log('  report: ' + REPORT_FILE);

  if (write) {
    if (newRows.length === 0) {
      console.log('[wiki-generations] nothing to write');
      return;
    }
    const file = path.join(DATA_DIR, 'generations.csv');
    const current = fs.readFileSync(file, 'utf8');
    const trimmed = current.endsWith('\n') ? current : current + '\n';
    const addition = newRows.map((row) =>
      csvLine([
        row.brand_slug,
        row.model_slug,
        row.name,
        row.year_start,
        row.year_end,
        row.is_current,
        row.source_url,
      ]),
    );
    fs.writeFileSync(file, trimmed + addition.join('\n') + '\n');
    console.log('[wiki-generations] appended ' + newRows.length + ' rows to ' + file);
  } else {
    console.log('[wiki-generations] dry run: no files changed (use --write to append rows)');
  }
}

const isMain = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

export {
  applyModelWindow,
  collectCandidates,
  extractGenerations,
  getSections,
  getWikitext,
  isDisambiguation,
  loadCatalog,
  pageProduction,
  parseProductionYears,
  pickChain,
  productionFields,
  wikiTitleFromUrl,
};

if (isMain) {
  main().catch((error) => {
    console.error('[wiki-generations] failed:', error);
    process.exit(1);
  });
}
