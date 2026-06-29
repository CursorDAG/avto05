import type { Prisma, Tariff } from '@avto05/db';
import { TariffFeatures } from '@avto05/validators';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { z } from 'zod';

import { PrismaService } from '../prisma/prisma.service.js';

import { tariffFeatures } from './billing-events.service.js';

type CreateTariffInput = {
  code: string;
  name: string;
  priceRub: number;
  durationDays?: number | null;
  features: z.infer<typeof TariffFeatures>;
  isActive?: boolean;
};

type UpdateTariffInput = Partial<CreateTariffInput>;

@Injectable()
export class TariffsService {
  constructor(private readonly prisma: PrismaService) {}

  async listPublic(): Promise<Tariff[]> {
    return this.prisma.tariff.findMany({
      where: { isActive: true },
      orderBy: [{ priceRub: 'asc' }],
    });
  }

  async listAdmin(): Promise<Tariff[]> {
    return this.prisma.tariff.findMany({ orderBy: [{ code: 'asc' }] });
  }

  async getByCodeOrThrow(code: string): Promise<Tariff> {
    const tariff = await this.prisma.tariff.findUnique({ where: { code } });
    if (!tariff) {
      throw new NotFoundException({
        type: 'urn:avto05:tariff:not-found',
        title: 'Tariff not found',
        status: 404,
        detail: `Тариф с кодом "${code}" не найден.`,
      });
    }
    if (!tariff.isActive) {
      throw new ConflictException({
        type: 'urn:avto05:tariff:inactive',
        title: 'Tariff inactive',
        status: 409,
        detail: 'Тариф отключён администратором.',
      });
    }
    return tariff;
  }

  async getByIdOrThrow(id: string): Promise<Tariff> {
    const tariff = await this.prisma.tariff.findUnique({ where: { id } });
    if (!tariff) {
      throw new NotFoundException({
        type: 'urn:avto05:tariff:not-found',
        title: 'Tariff not found',
        status: 404,
      });
    }
    return tariff;
  }

  async create(input: CreateTariffInput): Promise<Tariff> {
    const features = TariffFeatures.parse(input.features);
    try {
      return await this.prisma.tariff.create({
        data: {
          code: input.code,
          name: input.name,
          priceRub: input.priceRub,
          durationDays: input.durationDays ?? null,
          features: features as unknown as Prisma.InputJsonValue,
          isActive: input.isActive ?? true,
        },
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException({
          type: 'urn:avto05:tariff:duplicate-code',
          title: 'Tariff already exists',
          status: 409,
          detail: `Тариф с кодом "${input.code}" уже существует.`,
        });
      }
      throw err;
    }
  }

  async update(id: string, input: UpdateTariffInput): Promise<Tariff> {
    await this.getByIdOrThrow(id);
    const data: Prisma.TariffUpdateInput = {};
    if (input.code !== undefined) data.code = input.code;
    if (input.name !== undefined) data.name = input.name;
    if (input.priceRub !== undefined) data.priceRub = input.priceRub;
    if (input.durationDays !== undefined) data.durationDays = input.durationDays;
    if (input.isActive !== undefined) data.isActive = input.isActive;
    if (input.features !== undefined) {
      data.features = TariffFeatures.parse(input.features) as unknown as Prisma.InputJsonValue;
    }
    try {
      return await this.prisma.tariff.update({ where: { id }, data });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException({
          type: 'urn:avto05:tariff:duplicate-code',
          title: 'Tariff already exists',
          status: 409,
        });
      }
      throw err;
    }
  }

  async deleteOrSoftDeactivate(id: string): Promise<Tariff> {
    // Если на тариф уже есть Order'ы — мягкое отключение, иначе физическое удаление.
    const existing = await this.getByIdOrThrow(id);
    const ordersCount = await this.prisma.order.count({ where: { tariffId: id } });
    if (ordersCount > 0) {
      return this.prisma.tariff.update({ where: { id }, data: { isActive: false } });
    }
    await this.prisma.tariff.delete({ where: { id } });
    return existing;
  }

  features(t: Tariff) {
    return tariffFeatures(t);
  }
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === 'P2002'
  );
}
