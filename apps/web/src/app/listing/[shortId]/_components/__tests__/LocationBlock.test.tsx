import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { LocationBlock } from '../LocationBlock';

function iframeSrc(): string {
  const iframe = document.querySelector('iframe');
  expect(iframe).not.toBeNull();
  return iframe!.getAttribute('src') ?? '';
}

describe('LocationBlock', () => {
  it('строит карту по адресу + городу + региону, а не по центру Махачкалы', () => {
    render(<LocationBlock cityName="Дербент" regionName="Дагестан" address="ул. Ленина, 10" />);

    expect(screen.getByText(/Дербент/)).toBeInTheDocument();
    expect(document.body.textContent).toContain('ул. Ленина, 10');

    const src = iframeSrc();
    expect(src).toContain(
      encodeURIComponent('ул. Ленина, 10, Дербент, Дагестан'),
    );
    expect(src).toContain('z=15');
    expect(src).not.toContain('42.985');
    expect(src).not.toContain('47.505');
  });

  it('без адреса показывает карту по городу объявления', () => {
    render(<LocationBlock cityName="Хасавюрт" regionName="Дагестан" />);

    const src = iframeSrc();
    expect(src).toContain(encodeURIComponent('Хасавюрт, Дагестан'));
    expect(src).toContain('z=11');
    expect(src).not.toContain('Махачкала');
    expect(document.body.textContent).not.toContain('ул. Ленина');
  });

  it('координаты объявления имеют приоритет над адресом', () => {
    render(
      <LocationBlock
        cityName="Дербент"
        regionName="Дагестан"
        address="ул. Ленина, 10"
        lat={42.985}
        lng={47.505}
      />,
    );

    expect(iframeSrc()).toBe(
      'https://yandex.ru/map-widget/v1/?ll=47.505,42.985&z=16&pt=47.505,42.985,pm2rdm',
    );
  });

  it('ссылка «Открыть на карте» ведёт на Яндекс-карты', () => {
    render(<LocationBlock cityName="Дербент" regionName="Дагестан" />);

    const link = screen.getByRole('link');
    expect(link.getAttribute('href')).toContain('https://yandex.ru/maps/');
  });
});
