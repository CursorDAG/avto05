import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { MapPointPicker, type MapPointPickerLabels } from '../MapPointPicker';

const labels: MapPointPickerLabels = {
  open: 'Указать точку на карте',
  loading: 'Загружаем карту…',
  hint: 'Нажмите на карту',
  reset: 'Убрать точку',
  error: 'Карта недоступна',
  selected: 'Точка отмечена',
};

describe('MapPointPicker', () => {
  it('без API-ключа не рендерится и не грузит Яндекс API', () => {
    const { container } = render(
      <MapPointPicker apiKey="" labels={labels} onPointChange={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
    expect(document.querySelector('script[src*="api-maps.yandex.ru"]')).toBeNull();
  });

  it('с ключом показывает кнопку выбора точки и не грузит API до клика', () => {
    render(<MapPointPicker apiKey="test-key" labels={labels} onPointChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Указать точку на карте/ })).toBeInTheDocument();
    expect(document.querySelector('script[src*="api-maps.yandex.ru"]')).toBeNull();
  });
});
