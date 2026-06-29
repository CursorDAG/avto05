import type { GibddCheckLinkDto, GibddLinksResponseDto } from '@avto05/types';
import { GIBDD_CHECK_AUTO_URL, Vin } from '@avto05/validators';
import { BadRequestException, Injectable } from '@nestjs/common';

const CHECKS: ReadonlyArray<GibddCheckLinkDto> = [
  {
    id: 'history',
    title: 'История регистраций',
    description:
      'Периоды владения, тип собственников (физ/юр лицо), смены владельцев. ' +
      'На сайте гибдд.рф откройте раздел «История регистрации».',
    deepLink: GIBDD_CHECK_AUTO_URL,
    requiresUserCaptcha: true,
  },
  {
    id: 'accidents',
    title: 'Участие в ДТП',
    description:
      'Сведения о ДТП, зафиксированных сотрудниками ГИБДД с 2015 года. ' +
      'На сайте гибдд.рф откройте раздел «Проверка на участие в ДТП».',
    deepLink: GIBDD_CHECK_AUTO_URL,
    requiresUserCaptcha: true,
  },
  {
    id: 'wanted',
    title: 'Нахождение в розыске',
    description:
      'Проверка нахождения транспортного средства в розыске МВД. ' +
      'На сайте гибдд.рф откройте раздел «Проверка нахождения в розыске».',
    deepLink: GIBDD_CHECK_AUTO_URL,
    requiresUserCaptcha: true,
  },
  {
    id: 'restrictions',
    title: 'Ограничения на регистрационные действия',
    description:
      'Наличие ограничений ГИБДД на регистрационные действия (аресты, запреты). ' +
      'На сайте гибдд.рф откройте раздел «Проверка наличия ограничений».',
    deepLink: GIBDD_CHECK_AUTO_URL,
    requiresUserCaptcha: true,
  },
];

@Injectable()
export class GibddService {
  links(rawVin: string): GibddLinksResponseDto {
    const parsed = Vin.safeParse(rawVin);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'VIN_INVALID',
        message: parsed.error.issues[0]?.message ?? 'Invalid VIN',
      });
    }
    return {
      vin: parsed.data,
      checks: CHECKS.map((c) => ({ ...c })),
      meta: {
        source: 'гибдд.рф (official public service)',
        free: true,
        ourCost: 0,
      },
    };
  }
}
