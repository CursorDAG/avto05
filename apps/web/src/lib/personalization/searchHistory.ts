export interface SearchSnapshot {
  ts: number;
  brandId?: string;
  modelId?: string;
  categoryId?: string;
  bodyType?: string[];
  fuelType?: string[];
  transmission?: string[];
  drive?: string[];
  priceFrom?: number;
  priceTo?: number;
  yearFrom?: number;
  yearTo?: number;
  regionId?: string;
  cityId?: string;
}

export const COOKIE_NAME = 'avto05_search_history';
export const MAX_ENTRIES = 20;
export const TTL_DAYS = 90;
export const MAX_COOKIE_BYTES = 3 * 1024;

const KEY_MAP = {
  ts: 't',
  brandId: 'b',
  modelId: 'm',
  categoryId: 'c',
  bodyType: 'bt',
  fuelType: 'ft',
  transmission: 'tr',
  drive: 'dr',
  priceFrom: 'pf',
  priceTo: 'pt',
  yearFrom: 'yf',
  yearTo: 'yt',
  regionId: 'r',
  cityId: 'ci',
} as const;

const REVERSE_KEY_MAP = Object.fromEntries(
  Object.entries(KEY_MAP).map(([k, v]) => [v, k]),
) as Record<string, keyof typeof KEY_MAP>;

interface PackedHistory {
  v: 1;
  h: Record<string, unknown>[];
}

function packSnapshot(s: SearchSnapshot): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const src = s as unknown as Record<string, unknown>;
  for (const [longKey, shortKey] of Object.entries(KEY_MAP)) {
    const value = src[longKey];
    if (value === undefined || value === null) continue;
    if (Array.isArray(value) && value.length === 0) continue;
    out[shortKey] = value;
  }
  return out;
}

function unpackSnapshot(packed: Record<string, unknown>): SearchSnapshot | null {
  const ts = packed[KEY_MAP.ts];
  if (typeof ts !== 'number' || !Number.isFinite(ts)) return null;
  const out: SearchSnapshot = { ts };
  const dst = out as unknown as Record<string, unknown>;
  for (const [shortKey, longKey] of Object.entries(REVERSE_KEY_MAP)) {
    if (longKey === 'ts') continue;
    const value = packed[shortKey];
    if (value === undefined || value === null) continue;
    if (longKey === 'bodyType' || longKey === 'fuelType' || longKey === 'transmission' || longKey === 'drive') {
      if (Array.isArray(value) && value.every((v) => typeof v === 'string')) {
        dst[longKey] = value;
      }
      continue;
    }
    if (longKey === 'priceFrom' || longKey === 'priceTo' || longKey === 'yearFrom' || longKey === 'yearTo') {
      if (typeof value === 'number' && Number.isFinite(value)) {
        dst[longKey] = value;
      }
      continue;
    }
    if (typeof value === 'string' && value.length > 0) {
      dst[longKey] = value;
    }
  }
  return out;
}

function toBase64(input: string): string {
  if (typeof window === 'undefined') {
    return Buffer.from(input, 'utf-8').toString('base64');
  }
  return window.btoa(unescape(encodeURIComponent(input)));
}

function fromBase64(input: string): string | null {
  try {
    if (typeof window === 'undefined') {
      return Buffer.from(input, 'base64').toString('utf-8');
    }
    return decodeURIComponent(escape(window.atob(input)));
  } catch {
    return null;
  }
}

function encodeHistory(snapshots: SearchSnapshot[]): string {
  const packed: PackedHistory = { v: 1, h: snapshots.map(packSnapshot) };
  return toBase64(JSON.stringify(packed));
}

function decodeHistory(raw: string): SearchSnapshot[] {
  const decoded = fromBase64(raw);
  if (!decoded) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(decoded);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== 'object') return [];
  const obj = parsed as { v?: unknown; h?: unknown };
  if (obj.v !== 1 || !Array.isArray(obj.h)) return [];
  const out: SearchSnapshot[] = [];
  for (const item of obj.h) {
    if (item && typeof item === 'object') {
      const snap = unpackSnapshot(item as Record<string, unknown>);
      if (snap) out.push(snap);
    }
  }
  return out;
}

function trimToCookieSize(snapshots: SearchSnapshot[]): SearchSnapshot[] {
  let list = snapshots.slice(0, MAX_ENTRIES);
  while (list.length > 0) {
    const encoded = encodeHistory(list);
    if (encoded.length <= MAX_COOKIE_BYTES) return list;
    list = list.slice(0, -1);
  }
  return [];
}

function snapshotsEqualKeys(a: SearchSnapshot, b: SearchSnapshot): boolean {
  return (
    a.brandId === b.brandId &&
    a.modelId === b.modelId &&
    a.categoryId === b.categoryId &&
    a.regionId === b.regionId &&
    a.cityId === b.cityId &&
    a.priceFrom === b.priceFrom &&
    a.priceTo === b.priceTo &&
    a.yearFrom === b.yearFrom &&
    a.yearTo === b.yearTo &&
    arraysEqual(a.bodyType, b.bodyType) &&
    arraysEqual(a.fuelType, b.fuelType) &&
    arraysEqual(a.transmission, b.transmission) &&
    arraysEqual(a.drive, b.drive)
  );
}

function arraysEqual(a?: string[], b?: string[]): boolean {
  if (a === undefined && b === undefined) return true;
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  const aSorted = [...a].sort();
  const bSorted = [...b].sort();
  return aSorted.every((v, i) => v === bSorted[i]);
}

export function isTrivialSnapshot(s: SearchSnapshot): boolean {
  return (
    !s.brandId &&
    !s.modelId &&
    !s.categoryId &&
    !s.regionId &&
    !s.cityId &&
    s.priceFrom === undefined &&
    s.priceTo === undefined &&
    s.yearFrom === undefined &&
    s.yearTo === undefined &&
    !s.bodyType?.length &&
    !s.fuelType?.length &&
    !s.transmission?.length &&
    !s.drive?.length
  );
}

function readCookieRaw(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${COOKIE_NAME}=`));
  if (!match) return null;
  const value = match.slice(COOKIE_NAME.length + 1);
  return value.length > 0 ? value : null;
}

function writeCookie(value: string): void {
  if (typeof document === 'undefined') return;
  const maxAge = TTL_DAYS * 24 * 60 * 60;
  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const secure = isHttps ? '; Secure' : '';
  document.cookie = `${COOKIE_NAME}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

export function getCookieHistory(): SearchSnapshot[] {
  const raw = readCookieRaw();
  if (!raw) return [];
  return decodeHistory(raw);
}

export function addSearchSnapshot(snap: Omit<SearchSnapshot, 'ts'> & { ts?: number }): void {
  if (typeof document === 'undefined') return;
  const fullSnap: SearchSnapshot = { ...snap, ts: snap.ts ?? Date.now() };
  if (isTrivialSnapshot(fullSnap)) return;
  const current = getCookieHistory();
  const existingIdx = current.findIndex((existing) => snapshotsEqualKeys(existing, fullSnap));
  let next: SearchSnapshot[];
  if (existingIdx >= 0) {
    const updated = { ...current[existingIdx], ts: fullSnap.ts };
    next = [updated, ...current.slice(0, existingIdx), ...current.slice(existingIdx + 1)];
  } else {
    next = [fullSnap, ...current];
  }
  next = trimToCookieSize(next);
  writeCookie(encodeHistory(next));
}

export function clearSearchHistory(): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function readSearchHistoryFromCookie(cookieHeader: string | null): SearchSnapshot[] {
  if (!cookieHeader) return [];
  const parts = cookieHeader.split(';').map((p) => p.trim());
  const found = parts.find((p) => p.startsWith(`${COOKIE_NAME}=`));
  if (!found) return [];
  const value = found.slice(COOKIE_NAME.length + 1);
  if (!value) return [];
  return decodeHistory(value);
}
