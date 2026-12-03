import { zodResolver } from '@hookform/resolvers/zod';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';

import { VehicleFormSchema, type VehicleFormValues } from './vehicleFormSchema';

// Минимальный валидный набор полей формы (без координат карты).
const BASE_VALUES: VehicleFormValues = {
  title: 'Mercedes-Benz E-Class 2019',
  description: 'Отличное состояние, один владелец, полный комплект документов.',
  price: '2500000',
  currency: 'RUB',
  isNegotiable: false,
  isExchange: false,
  brandId: 'brand-1',
  modelId: 'model-1',
  generationId: '',
  trimId: '',
  year: 2019,
  mileage: 45_000,
  vin: '',
  bodyType: 'SEDAN',
  fuelType: 'PETROL',
  transmission: 'AUTOMATIC',
  drive: 'RWD',
  color: 'Чёрный',
  condition: 'USED',
  regionId: 'region-1',
  cityId: 'city-1',
  address: '',
  vehicleAccounting: 'RU',
  customsCleared: true,
  attributes: {},
};

function Harness({ onSubmit }: { onSubmit: () => void }): JSX.Element {
  const { register, handleSubmit } = useForm<VehicleFormValues>({
    resolver: zodResolver(VehicleFormSchema),
    defaultValues: BASE_VALUES,
  });
  return (
    <form onSubmit={handleSubmit(() => onSubmit())}>
      {/* В форме создания объявления так же регистрируются скрытые координаты. */}
      <input type="hidden" {...register('lat')} />
      <input type="hidden" {...register('lng')} />
      <button type="submit">Опубликовать</button>
    </form>
  );
}

describe('VehicleFormSchema', () => {
  it('принимает форму без выбранной точки на карте (пустые lat/lng)', () => {
    const parsed = VehicleFormSchema.safeParse({ ...BASE_VALUES, lat: '', lng: '' });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.lat).toBeUndefined();
      expect(parsed.data.lng).toBeUndefined();
    }
  });

  it('сохраняет выбранные координаты числами', () => {
    const parsed = VehicleFormSchema.safeParse({ ...BASE_VALUES, lat: 43.0198, lng: 47.469 });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.lat).toBeCloseTo(43.0198);
      expect(parsed.data.lng).toBeCloseTo(47.469);
    }
  });

  it('отклоняет координаты вне допустимого диапазона', () => {
    expect(VehicleFormSchema.safeParse({ ...BASE_VALUES, lat: 91, lng: 47.469 }).success).toBe(
      false,
    );
    expect(VehicleFormSchema.safeParse({ ...BASE_VALUES, lng: 181 }).success).toBe(false);
  });

  // [contract-change 2026-12-03] Телефон перестал быть обязательным.
  describe('contactPhone', () => {
    it('публикует объявление без телефона', () => {
      expect(VehicleFormSchema.safeParse({ ...BASE_VALUES, contactPhone: '' }).success).toBe(true);
      expect(VehicleFormSchema.safeParse(BASE_VALUES).success).toBe(true);
    });

    it.each(['+7 (928) 000-00-00', '8 928 000 00 00', '79280000000', '9280000000'])(
      'принимает человеческий формат %s',
      (contactPhone) => {
        expect(VehicleFormSchema.safeParse({ ...BASE_VALUES, contactPhone }).success).toBe(true);
      },
    );

    it('отклоняет слишком короткий номер с ошибкой на поле', () => {
      const parsed = VehicleFormSchema.safeParse({ ...BASE_VALUES, contactPhone: '123' });
      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        expect(parsed.error.issues[0]?.path).toEqual(['contactPhone']);
      }
    });

    it('отклоняет буквы в номере', () => {
      expect(
        VehicleFormSchema.safeParse({ ...BASE_VALUES, contactPhone: 'позвоните мне' }).success,
      ).toBe(false);
    });
  });
});

describe('форма создания объявления', () => {
  it('отправляется, когда скрытые поля lat/lng остаются пустыми', async () => {
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} />);

    await userEvent.click(screen.getByRole('button', { name: 'Опубликовать' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });
});
