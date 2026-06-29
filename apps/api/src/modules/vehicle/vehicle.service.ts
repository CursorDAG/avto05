import type {
  GibddCheckLinkDto,
  VehicleReportResponseDto,
  VehicleReportSourcesStatusDto,
  VinDecodeResponseDto,
  VinReportPledgeDto,
} from '@avto05/types';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

import { GibddService } from '../gibdd/gibdd.service.js';
import { ReportService } from '../report/report.service.js';
import { VinService } from '../vin/vin.service.js';

@Injectable()
export class VehicleService {
  private readonly logger = new Logger(VehicleService.name);

  constructor(
    private readonly vin: VinService,
    private readonly report: ReportService,
    private readonly gibdd: GibddService,
  ) {}

  async byVin(vin: string): Promise<VehicleReportResponseDto> {
    const [vinRes, reportRes, gibddRes] = await Promise.allSettled([
      this.vin.decode(vin),
      this.report.byVin(vin),
      Promise.resolve().then(() => this.gibdd.links(vin)),
    ]);

    const vehicle: VinDecodeResponseDto | null =
      vinRes.status === 'fulfilled' ? vinRes.value : null;
    if (vinRes.status === 'rejected') {
      this.logger.warn(
        `VIN decode failed for ${vin}: ${(vinRes.reason as Error)?.message ?? vinRes.reason}`,
      );
    }

    let pledges: VinReportPledgeDto[] = [];
    let fnpStatus: VehicleReportSourcesStatusDto['fnp'] = 'unavailable';
    let reportCached = false;
    if (reportRes.status === 'fulfilled') {
      pledges = reportRes.value.pledges;
      fnpStatus = reportRes.value.sources.fnp;
      reportCached = reportRes.value.cached;
    } else {
      this.logger.warn(
        `Report lookup failed for ${vin}: ${
          (reportRes.reason as Error)?.message ?? reportRes.reason
        }`,
      );
    }

    const externalChecks: GibddCheckLinkDto[] =
      gibddRes.status === 'fulfilled' ? gibddRes.value.checks : [];
    if (gibddRes.status === 'rejected') {
      this.logger.warn(
        `GIBDD links failed for ${vin}: ${
          (gibddRes.reason as Error)?.message ?? gibddRes.reason
        }`,
      );
    }

    const vinStatus: VehicleReportSourcesStatusDto['vin'] = vehicle ? 'ok' : 'unavailable';

    if (!vehicle && fnpStatus === 'unavailable' && externalChecks.length === 0) {
      throw new ServiceUnavailableException({
        code: 'VEHICLE_REPORT_UNAVAILABLE',
        message: 'Источники данных временно недоступны — попробуйте позже',
      });
    }

    return {
      vin,
      vehicle,
      pledges,
      executions: [],
      externalChecks,
      sources: {
        vin: vinStatus,
        fnp: fnpStatus,
        fssp: 'pending',
        gibdd: 'ok',
      },
      cached: reportCached,
      fetchedAt: new Date().toISOString(),
    };
  }
}
