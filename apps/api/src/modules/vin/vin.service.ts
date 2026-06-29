import type { VinDecodeResponseDto } from '@avto05/types';
import { Vin, VIN_REGEX } from '@avto05/validators';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';

import wmiData from './data/wmi.json' with { type: 'json' };

type WmiEntry = { name: string; country: string };
type WmiDataShape = {
  entries: Record<string, WmiEntry>;
  yearCodes: Record<string, number>;
  yearCodes2010: Record<string, number>;
};

type NhtsaResult = {
  Variable: string;
  Value: string | null;
};

type NhtsaResponse = {
  Results: NhtsaResult[];
};

export interface NhtsaHttpClient {
  fetch(url: string, signal: AbortSignal): Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
}

const DEFAULT_NHTSA_TIMEOUT_MS = 3000;
const NHTSA_BASE_URL = 'https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVin';

// VIN year decoding: 10-я позиция. Поскольку коды цикличны (30 лет),
// необходимо различать 1980-2009 и 2010-2039 по 7-й позиции.
// 7-я позиция: если цифра — год из "старого" цикла (до 2009),
// если буква — из "нового" (2010+). Источник: SAE J272, NHTSA spec.
function decodeYearFromVin(vin: string, data: WmiDataShape): number | undefined {
  if (vin.length < 10) return undefined;
  const yearChar = vin[9];
  const seventhChar = vin[6];
  if (!yearChar || !seventhChar) return undefined;

  const isNumericSeventh = /[0-9]/.test(seventhChar);
  const year = isNumericSeventh ? data.yearCodes[yearChar] : data.yearCodes2010[yearChar];
  return typeof year === 'number' ? year : undefined;
}

@Injectable()
export class VinService {
  private readonly logger = new Logger(VinService.name);
  private readonly wmi: WmiDataShape;
  private timeoutMs = DEFAULT_NHTSA_TIMEOUT_MS;
  private httpClient: NhtsaHttpClient = {
    async fetch(url, signal) {
      const res = await fetch(url, { signal });
      return {
        ok: res.ok,
        status: res.status,
        json: () => res.json(),
      };
    },
  };

  constructor() {
    this.wmi = wmiData as WmiDataShape;
  }

  // для unit-тестов: позволяет подменить HTTP-клиент и таймаут без обращения к DI.
  _setTestDeps(deps: { timeoutMs?: number; httpClient?: NhtsaHttpClient }): void {
    if (deps.timeoutMs !== undefined) this.timeoutMs = deps.timeoutMs;
    if (deps.httpClient) this.httpClient = deps.httpClient;
  }

  async decode(rawVin: string): Promise<VinDecodeResponseDto> {
    const parsed = Vin.safeParse(rawVin);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'VIN_INVALID',
        message: parsed.error.issues[0]?.message ?? 'Invalid VIN',
      });
    }
    const vin = parsed.data;

    const wmi = this.lookupWmi(vin);
    const yearFromVin = decodeYearFromVin(vin, this.wmi);

    const nhtsa = await this.fetchNhtsa(vin);

    if (!wmi && !nhtsa) {
      throw new BadRequestException({
        code: 'VIN_UNKNOWN',
        message: 'VIN не распознан ни локальным словарём, ни NHTSA',
      });
    }

    const manufacturerSource: 'wmi' | 'nhtsa' | 'both' =
      wmi && nhtsa ? 'both' : wmi ? 'wmi' : 'nhtsa';

    const manufacturerName = wmi?.name ?? nhtsa?.make ?? 'Unknown';
    const manufacturerCountry = wmi?.country ?? nhtsa?.country ?? 'Unknown';

    const model = nhtsa?.model;
    const year = nhtsa?.year ?? yearFromVin;
    const engine =
      nhtsa?.cylinders !== undefined || nhtsa?.fuelType
        ? {
            ...(nhtsa.cylinders !== undefined ? { cylinders: nhtsa.cylinders } : {}),
            ...(nhtsa.fuelType ? { fuelType: nhtsa.fuelType } : {}),
          }
        : undefined;

    const enrichmentSource: 'wmi' | 'nhtsa' | 'both' = manufacturerSource;

    return {
      vin,
      manufacturer: {
        name: manufacturerName,
        country: manufacturerCountry,
        source: manufacturerSource,
      },
      ...(model ? { model } : {}),
      ...(year !== undefined ? { year } : {}),
      ...(engine ? { engine } : {}),
      enrichmentSource,
    };
  }

  private lookupWmi(vin: string): WmiEntry | undefined {
    const three = vin.slice(0, 3);
    const two = vin.slice(0, 2);
    return this.wmi.entries[three] ?? this.wmi.entries[two];
  }

  private async fetchNhtsa(vin: string): Promise<{
    make?: string;
    model?: string;
    year?: number;
    country?: string;
    cylinders?: number;
    fuelType?: string;
  } | undefined> {
    const url = `${NHTSA_BASE_URL}/${encodeURIComponent(vin)}?format=json`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.httpClient.fetch(url, controller.signal);
      if (!res.ok) {
        this.logger.warn(`NHTSA ${res.status} for VIN ${vin}`);
        return undefined;
      }
      const body = (await res.json()) as NhtsaResponse;
      return extractNhtsa(body);
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError';
      this.logger.warn(
        `NHTSA ${aborted ? 'timeout' : 'failure'} for VIN ${vin}: ${(err as Error).message}`,
      );
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  }
}

function pick(results: NhtsaResult[], variable: string): string | undefined {
  const item = results.find((r) => r.Variable === variable);
  const val = item?.Value?.trim();
  return val && val.length > 0 && val.toLowerCase() !== 'not applicable' ? val : undefined;
}

function extractNhtsa(body: NhtsaResponse): {
  make?: string;
  model?: string;
  year?: number;
  country?: string;
  cylinders?: number;
  fuelType?: string;
} | undefined {
  if (!body?.Results || body.Results.length === 0) return undefined;
  const results = body.Results;

  const make = pick(results, 'Make');
  const model = pick(results, 'Model');
  const modelYearStr = pick(results, 'Model Year');
  const country = pick(results, 'Plant Country');
  const cylindersStr = pick(results, 'Engine Number of Cylinders');
  const fuelType = pick(results, 'Fuel Type - Primary');

  if (!make && !model && !modelYearStr && !country) {
    return undefined;
  }

  const year = modelYearStr ? Number.parseInt(modelYearStr, 10) : undefined;
  const cylinders = cylindersStr ? Number.parseInt(cylindersStr, 10) : undefined;

  const result: {
    make?: string;
    model?: string;
    year?: number;
    country?: string;
    cylinders?: number;
    fuelType?: string;
  } = {};
  if (make) result.make = toTitleCase(make);
  if (model) result.model = model;
  if (year !== undefined && Number.isFinite(year)) result.year = year;
  if (country) result.country = toTitleCase(country);
  if (cylinders !== undefined && Number.isFinite(cylinders)) result.cylinders = cylinders;
  if (fuelType) result.fuelType = fuelType;
  return Object.keys(result).length > 0 ? result : undefined;
}

function toTitleCase(s: string): string {
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w.length > 0 ? w[0]!.toUpperCase() + w.slice(1) : w))
    .join(' ');
}

export { VIN_REGEX };
