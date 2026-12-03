import {
  BodyType,
  Condition,
  CreateListingRequest,
  DriveType,
  FuelType,
  Transmission,
} from '@avto05/validators';
import { z } from 'zod';

const CURRENT_YEAR = new Date().getFullYear() + 1;

// Скрытые поля lat/lng регистрируются в RHF и при пустом значении приходят в
// валидатор пустой строкой. Координаты необязательны (точку на карте ставят не
// всегда, а без YANDEX_MAPS_API_KEY виджет карты вообще не рендерится), поэтому
// '' нужно приводить к undefined: иначе z.number().optional() отклоняет форму и
// submit молча не уходит — без ошибки на экране, потому что скрытых полей нет в UI.
const optionalCoordinate = (min: number, max: number) =>
  z.preprocess(
    (value) =>
      value === '' || value === null || (typeof value === 'number' && Number.isNaN(value))
        ? undefined
        : value,
    z.coerce
      .number({ invalid_type_error: 'Некорректная координата' })
      .min(min, 'Некорректная координата')
      .max(max, 'Некорректная координата')
      .optional(),
  );

export const VehicleFormSchema = CreateListingRequest.omit({ categoryId: true }).extend({
  title: z.string().trim().min(8, 'Заголовок — минимум 8 символов').max(120),
  description: z.string().trim().min(20, 'Описание — минимум 20 символов').max(8000),
  price: z
    .string()
    .trim()
    .min(1, 'Укажите цену')
    .refine((value) => Number(value) > 0, 'Цена должна быть больше нуля'),
  brandId: z.string().min(1, 'Выберите марку'),
  modelId: z.string().min(1, 'Выберите модель'),
  year: z
    .number({ invalid_type_error: 'Укажите год выпуска', required_error: 'Укажите год выпуска' })
    .int()
    .min(1950, 'Год не раньше 1950')
    .max(CURRENT_YEAR, 'Год не позже следующего'),
  mileage: z
    .number({ invalid_type_error: 'Укажите пробег', required_error: 'Укажите пробег' })
    .int()
    .min(0, 'Пробег не может быть отрицательным')
    .max(2_000_000, 'Проверьте пробег'),
  vin: z
    .string()
    .trim()
    .max(17)
    .optional()
    .refine(
      (value) => !value || /^[A-HJ-NPR-Z0-9]{17}$/.test(value.toUpperCase()),
      'VIN — 17 символов без I, O и Q',
    ),
  generationId: z.string().optional(),
  trimId: z.string().optional(),
  engineVolume: z.preprocess(
    (value) =>
      value === '' || value === null || (typeof value === 'number' && Number.isNaN(value))
        ? undefined
        : value,
    z.number().min(0.1, 'Объём от 0,1 л').max(20, 'Объём до 20 л').optional(),
  ),
  enginePower: z.preprocess(
    (value) =>
      value === '' || value === null || (typeof value === 'number' && Number.isNaN(value))
        ? undefined
        : value,
    z.number().int().min(1, 'Мощность от 1 л.с.').max(2000, 'Проверьте мощность').optional(),
  ),
  bodyType: z.string().min(1, 'Выберите тип кузова').pipe(BodyType),
  fuelType: z.string().min(1, 'Выберите тип топлива').pipe(FuelType),
  transmission: z.string().min(1, 'Выберите коробку передач').pipe(Transmission),
  drive: z.string().min(1, 'Выберите привод').pipe(DriveType),
  condition: z.string().min(1, 'Выберите состояние').pipe(Condition),
  color: z.string().trim().min(2, 'Укажите цвет').max(32),
  regionId: z.string().min(1, 'Выберите регион'),
  cityId: z.string().min(1, 'Выберите город'),
  address: z.string().trim().max(200, 'Адрес — не больше 200 символов').optional(),
  // [contract-change 2026-12-03] Телефон необязателен: без него объявление
  // публикуется, а покупатель пишет в чат. Пустая строка — это «не указывать»,
  // поэтому проверяем только заполненное значение.
  contactPhone: z
    .string()
    .trim()
    .max(20, 'Слишком длинный номер')
    .refine((value) => !value || /^[+\d\s()-]+$/.test(value), 'Лишние символы в номере')
    .refine((value) => !value || isRuPhoneLike(value), 'Укажите номер в формате +7 (928) 000-00-00')
    .optional(),
  lat: optionalCoordinate(-90, 90),
  lng: optionalCoordinate(-180, 180),
});

export type VehicleFormValues = z.infer<typeof VehicleFormSchema>;

/** Те же правила, что у API: 10 цифр или 11 с 7/8 в начале. */
export function isRuPhoneLike(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  return (
    (digits.length === 11 && (digits.startsWith('7') || digits.startsWith('8'))) ||
    digits.length === 10
  );
}
