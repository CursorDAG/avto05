import type { VinReportPledgeDto } from '@avto05/types';
import { Injectable, Logger } from '@nestjs/common';

const DEFAULT_TIMEOUT_MS = 5000;
const FNP_SEARCH_URL = 'https://www.reestr-zalogov.ru/api/v1/search';

export type FnpSearchKind = 'vin' | 'plate';

export type FnpFetchResult =
  | { status: 'ok'; pledges: VinReportPledgeDto[] }
  | { status: 'unavailable' }
  | { status: 'error' };

export interface FnpHttpClient {
  fetch(
    url: string,
    init: { method: 'POST'; headers: Record<string, string>; body: string },
    signal: AbortSignal,
  ): Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
}

type RawPledge = {
  registrationNumber?: unknown;
  id?: unknown;
  pledgeId?: unknown;
  pledgor?: { fullName?: unknown } | unknown;
  pledgee?: { fullName?: unknown } | unknown;
  notary?: { fullName?: unknown } | unknown;
  dateRegistration?: unknown;
  dateRegistered?: unknown;
  dateUpdate?: unknown;
  dateUpdated?: unknown;
};

type RawResponse = {
  items?: RawPledge[];
  data?: RawPledge[];
  results?: RawPledge[];
};

// Публичный JSON API ФНП (https://www.reestr-zalogov.ru) принимает POST c фильтром.
// Если API недоступен — возвращаем unavailable без кэша (см. комментарий к отчёту).
// Скрейпинг HTML формы /search в запасе — включим при 403/блокировке реального endpoint.
@Injectable()
export class FnpClient {
  private readonly logger = new Logger(FnpClient.name);
  private timeoutMs = DEFAULT_TIMEOUT_MS;
  private httpClient: FnpHttpClient = {
    async fetch(url, init, signal) {
      const res = await fetch(url, { ...init, signal });
      return {
        ok: res.ok,
        status: res.status,
        json: () => res.json(),
      };
    },
  };

  _setTestDeps(deps: { timeoutMs?: number; httpClient?: FnpHttpClient }): void {
    if (deps.timeoutMs !== undefined) this.timeoutMs = deps.timeoutMs;
    if (deps.httpClient) this.httpClient = deps.httpClient;
  }

  async searchByVin(vin: string): Promise<FnpFetchResult> {
    return this.search({ kind: 'vin', value: vin });
  }

  async searchByPlate(plate: string): Promise<FnpFetchResult> {
    return this.search({ kind: 'plate', value: plate });
  }

  private async search(params: { kind: FnpSearchKind; value: string }): Promise<FnpFetchResult> {
    const body = JSON.stringify(
      params.kind === 'vin'
        ? { vehicle: { vin: params.value } }
        : { vehicle: { registrationNumber: params.value } },
    );

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.httpClient.fetch(
        FNP_SEARCH_URL,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            accept: 'application/json',
            'user-agent': 'avto05.ru/1.0 (+https://avto05.ru)',
          },
          body,
        },
        controller.signal,
      );
      if (!res.ok) {
        this.logger.warn(`FNP ${res.status} for ${params.kind}=${params.value}`);
        return res.status >= 500 || res.status === 429
          ? { status: 'unavailable' }
          : { status: 'error' };
      }
      const raw = (await res.json()) as RawResponse;
      return { status: 'ok', pledges: extractPledges(raw) };
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError';
      this.logger.warn(
        `FNP ${aborted ? 'timeout' : 'failure'} for ${params.kind}=${params.value}: ${
          (err as Error).message
        }`,
      );
      return { status: 'unavailable' };
    } finally {
      clearTimeout(timer);
    }
  }
}

function extractPledges(raw: RawResponse): VinReportPledgeDto[] {
  const items = raw.items ?? raw.data ?? raw.results ?? [];
  const out: VinReportPledgeDto[] = [];
  for (const item of items) {
    const pledgeId = pickString(item.registrationNumber) ?? pickString(item.pledgeId) ?? pickString(item.id);
    if (!pledgeId) continue;
    const dateRegistered = pickString(item.dateRegistration) ?? pickString(item.dateRegistered);
    if (!dateRegistered) continue;
    const pledge: VinReportPledgeDto = {
      pledgeId,
      pledgor: pickFullName(item.pledgor) ?? 'Не указано',
      pledgee: pickFullName(item.pledgee) ?? 'Не указано',
      notary: pickFullName(item.notary) ?? 'Не указано',
      dateRegistered,
    };
    const dateUpdated = pickString(item.dateUpdate) ?? pickString(item.dateUpdated);
    if (dateUpdated) pledge.dateUpdated = dateUpdated;
    out.push(pledge);
  }
  return out;
}

function pickString(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim().length > 0 ? v.trim() : undefined;
}

function pickFullName(v: unknown): string | undefined {
  if (typeof v === 'string') return pickString(v);
  if (v && typeof v === 'object' && 'fullName' in v) {
    return pickString((v as { fullName: unknown }).fullName);
  }
  return undefined;
}
