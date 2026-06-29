import type { VinReportResponseDto } from '@avto05/types';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';

import { REDIS } from '../../common/redis/redis.module.js';

import { FnpClient, type FnpFetchResult } from './clients/fnp.client.js';
import { FsspClient } from './clients/fssp.client.js';

const CACHE_TTL_SEC = 24 * 60 * 60;
const VIN_KEY_PREFIX = 'report:vin:';
const PLATE_KEY_PREFIX = 'report:plate:';

@Injectable()
export class ReportService {
  private readonly logger = new Logger(ReportService.name);

  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(FnpClient) private readonly fnp: FnpClient,
    @Inject(FsspClient) private readonly fssp: FsspClient,
  ) {}

  async byVin(vin: string): Promise<VinReportResponseDto> {
    return this.getOrFetch({
      cacheKey: VIN_KEY_PREFIX + vin,
      query: { vin },
      fetch: () => this.fnp.searchByVin(vin),
    });
  }

  async byPlate(plate: string): Promise<VinReportResponseDto> {
    return this.getOrFetch({
      cacheKey: PLATE_KEY_PREFIX + plate,
      query: { plate },
      fetch: () => this.fnp.searchByPlate(plate),
    });
  }

  private async getOrFetch(opts: {
    cacheKey: string;
    query: { vin?: string; plate?: string };
    fetch: () => Promise<FnpFetchResult>;
  }): Promise<VinReportResponseDto> {
    const cached = await this.readCache(opts.cacheKey);
    if (cached) return { ...cached, cached: true };

    const fnpResult = await opts.fetch();
    const fsspResult = await this.fssp.search();
    const fetchedAt = new Date().toISOString();

    if (fnpResult.status === 'ok') {
      const payload: VinReportResponseDto = {
        query: opts.query,
        pledges: fnpResult.pledges,
        executions: [],
        cached: false,
        fetchedAt,
        sources: { fnp: 'ok', fssp: fsspResult.status },
      };
      await this.writeCache(opts.cacheKey, payload);
      return payload;
    }

    // Ошибки внешнего API НЕ кэшируем, чтобы при восстановлении узнавать о
    // настоящих данных без ожидания истечения TTL.
    return {
      query: opts.query,
      pledges: [],
      executions: [],
      cached: false,
      fetchedAt,
      sources: { fnp: fnpResult.status, fssp: fsspResult.status },
    };
  }

  private async readCache(key: string): Promise<VinReportResponseDto | null> {
    try {
      const raw = await this.redis.get(key);
      if (!raw) return null;
      return JSON.parse(raw) as VinReportResponseDto;
    } catch (err) {
      this.logger.warn(`Redis read failed for ${key}: ${(err as Error).message}`);
      return null;
    }
  }

  private async writeCache(key: string, value: VinReportResponseDto): Promise<void> {
    try {
      await this.redis.set(key, JSON.stringify(value), 'EX', CACHE_TTL_SEC);
    } catch (err) {
      this.logger.warn(`Redis write failed for ${key}: ${(err as Error).message}`);
    }
  }
}
