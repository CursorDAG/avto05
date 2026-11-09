import type { BodyType, DriveType, FuelType, Transmission } from '@avto05/validators';

export const BODY_TYPE_OPTIONS: ReadonlyArray<{ value: BodyType; label: string }> = [
  { value: 'SEDAN', label: 'Седан' },
  { value: 'HATCHBACK', label: 'Хэтчбек' },
  { value: 'LIFTBACK', label: 'Лифтбек' },
  { value: 'WAGON', label: 'Универсал' },
  { value: 'COUPE', label: 'Купе' },
  { value: 'CABRIO', label: 'Кабриолет' },
  { value: 'SUV', label: 'Внедорожник' },
  { value: 'CROSSOVER', label: 'Кроссовер' },
  { value: 'PICKUP', label: 'Пикап' },
  { value: 'MINIVAN', label: 'Минивэн' },
  { value: 'LIMO', label: 'Лимузин' },
];

export const FUEL_TYPE_OPTIONS: ReadonlyArray<{ value: FuelType; label: string }> = [
  { value: 'PETROL', label: 'Бензин' },
  { value: 'DIESEL', label: 'Дизель' },
  { value: 'HYBRID', label: 'Гибрид' },
  { value: 'ELECTRIC', label: 'Электро' },
  { value: 'GAS_LPG', label: 'Газ (LPG)' },
  { value: 'GAS_CNG', label: 'Газ (CNG)' },
];

export const TRANSMISSION_OPTIONS: ReadonlyArray<{ value: Transmission; label: string }> = [
  { value: 'MANUAL', label: 'Механика' },
  { value: 'AUTOMATIC', label: 'Автомат' },
  { value: 'ROBOT', label: 'Робот' },
  { value: 'CVT', label: 'Вариатор' },
];

export const DRIVE_OPTIONS: ReadonlyArray<{ value: DriveType; label: string }> = [
  { value: 'FWD', label: 'Передний' },
  { value: 'RWD', label: 'Задний' },
  { value: 'AWD', label: 'Полный' },
];

const BODY_TYPE_LABEL = new Map(BODY_TYPE_OPTIONS.map((option) => [option.value, option.label]));
const FUEL_TYPE_LABEL = new Map(FUEL_TYPE_OPTIONS.map((option) => [option.value, option.label]));
const TRANSMISSION_LABEL = new Map(
  TRANSMISSION_OPTIONS.map((option) => [option.value, option.label]),
);
const DRIVE_LABEL = new Map(DRIVE_OPTIONS.map((option) => [option.value, option.label]));

export function bodyTypeLabel(value: string): string {
  return BODY_TYPE_LABEL.get(value as BodyType) ?? value;
}

export function fuelTypeLabel(value: string): string {
  return FUEL_TYPE_LABEL.get(value as FuelType) ?? value;
}

export function transmissionLabel(value: string): string {
  return TRANSMISSION_LABEL.get(value as Transmission) ?? value;
}

export function driveLabel(value: string): string {
  return DRIVE_LABEL.get(value as DriveType) ?? value;
}

export function engineLabel(volume: number | null, power: number | null): string {
  const parts: string[] = [];
  if (volume !== null) parts.push(`${volume} л`);
  if (power !== null) parts.push(`${power} л.с.`);
  return parts.length > 0 ? parts.join(' · ') : '—';
}

export function yearsLabel(yearStart: number, yearEnd: number | null): string {
  return yearEnd === null ? `с ${yearStart}` : `${yearStart}–${yearEnd}`;
}
