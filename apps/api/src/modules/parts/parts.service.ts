// [track-W12] Parts API — резолв VIN → catalog refs (brandId / modelId /
// generationId / year). Использует VinService (трек O1) и каталог брендов /
// моделей / поколений. Если декодер не вернул ни brand, ни model — 404.
//
// Возвращаем только то, что удалось зарезолвить: brandId опционален (для
// неизвестных WMI), modelId опционален (NHTSA может не отдать модель),
// generationId опционален. Поле year — из VIN-декодера. Кэширование на этом
// уровне не делаем: VinService уже отвечает быстро (in-memory WMI + 3s
// NHTSA таймаут), отдельный кэш по vin → vehicle добавим в трек O2.

import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { VinService } from '../vin/vin.service.js';

export interface VehicleByVinResult {
  vin: string;
  brandId: string | null;
  modelId: string | null;
  generationId: string | null;
  year: number | null;
  source: {
    brand: 'wmi' | 'nhtsa' | 'both' | 'catalog' | null;
  };
}

@Injectable()
export class PartsService {
  constructor(
    private readonly vin: VinService,
    private readonly prisma: PrismaService,
  ) {}

  async vehicleByVin(rawVin: string): Promise<VehicleByVinResult> {
    const decoded = await this.vin.decode(rawVin);

    const manufacturerName = decoded.manufacturer.name;
    const modelName = decoded.model ?? null;
    const year = decoded.year ?? null;

    if (!manufacturerName && !modelName) {
      throw new NotFoundException({
        code: 'VIN_NOT_RESOLVED',
        message: 'VIN decoded but neither brand nor model is recognizable',
      });
    }

    const brand = manufacturerName
      ? await this.prisma.brand.findFirst({
          where: { name: { equals: manufacturerName, mode: 'insensitive' } },
          select: { id: true },
        })
      : null;

    let modelId: string | null = null;
    if (brand && modelName) {
      const model = await this.prisma.model.findFirst({
        where: {
          brandId: brand.id,
          name: { equals: modelName, mode: 'insensitive' },
        },
        select: { id: true },
      });
      modelId = model?.id ?? null;
    }

    let generationId: string | null = null;
    if (modelId && year) {
      const generation = await this.prisma.generation.findFirst({
        where: {
          modelId,
          yearStart: { lte: year },
          OR: [{ yearEnd: null }, { yearEnd: { gte: year } }],
        },
        orderBy: { yearStart: 'desc' },
        select: { id: true },
      });
      generationId = generation?.id ?? null;
    }

    if (!brand) {
      throw new NotFoundException({
        code: 'BRAND_NOT_IN_CATALOG',
        message: `VIN decoded to manufacturer '${manufacturerName}', but it is not in the avto05 catalog`,
      });
    }

    return {
      vin: decoded.vin,
      brandId: brand.id,
      modelId,
      generationId,
      year,
      source: { brand: decoded.manufacturer.source },
    };
  }
}
