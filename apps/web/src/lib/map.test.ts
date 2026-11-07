import { describe, expect, it } from 'vitest';

import { buildMapSearchText, buildMapView, type MapLocation, type MapView } from './map';

function expectView(view: MapView | null): MapView {
  if (!view) throw new Error('ожидали карту');
  return view;
}

const MAKHACHKALA: MapLocation = {
  lat: 42.985,
  lng: 47.505,
  cityName: 'Махачкала',
  regionName: 'Дагестан',
};

describe('buildMapSearchText', () => {
  it('склеивает адрес, город и регион', () => {
    expect(
      buildMapSearchText({
        address: ' ул. Ленина, 10 ',
        cityName: 'Дербент',
        regionName: 'Дагестан',
      }),
    ).toBe('ул. Ленина, 10, Дербент, Дагестан');
  });

  it('без адреса — только город и регион', () => {
    expect(buildMapSearchText({ cityName: 'Дербент', regionName: 'Дагестан' })).toBe(
      'Дербент, Дагестан',
    );
  });

  it('пустая локация → null', () => {
    expect(buildMapSearchText({ address: '  ', cityName: '', regionName: null })).toBeNull();
  });
});

describe('buildMapView', () => {
  it('координаты — ll/pt в порядке долгота,широта', () => {
    const view = expectView(buildMapView(MAKHACHKALA));
    expect(view.embedUrl).toBe(
      'https://yandex.ru/map-widget/v1/?ll=47.505,42.985&z=16&pt=47.505,42.985,pm2rdm',
    );
    expect(view.externalUrl).toBe(
      'https://yandex.ru/maps/?ll=47.505,42.985&z=16&pt=47.505,42.985,pm2rdm',
    );
    expect(view.exact).toBe(true);
  });

  it('без координат, но с адресом — поиск по адресу с z=15', () => {
    const view = expectView(
      buildMapView({
        address: 'ул. Ленина, 10',
        cityName: 'Дербент',
        regionName: 'Дагестан',
      }),
    );
    const text = encodeURIComponent('ул. Ленина, 10, Дербент, Дагестан');
    expect(view.embedUrl).toBe(`https://yandex.ru/map-widget/v1/?text=${text}&z=15`);
    expect(view.externalUrl).toBe(`https://yandex.ru/maps/?text=${text}&z=15`);
    expect(view.exact).toBe(false);
  });

  it('без адреса — поиск по городу/региону с z=11, а не центр Махачкалы', () => {
    const view = expectView(buildMapView({ cityName: 'Хасавюрт', regionName: 'Дагестан' }));
    const text = encodeURIComponent('Хасавюрт, Дагестан');
    expect(view.embedUrl).toBe(`https://yandex.ru/map-widget/v1/?text=${text}&z=11`);
    expect(view.embedUrl).not.toContain('47.505');
    expect(view.embedUrl).not.toContain('Махачкала');
  });

  it('без локации → null (жёсткого fallback больше нет)', () => {
    expect(buildMapView({})).toBeNull();
    expect(buildMapView({ lat: 1, lng: null })).toBeNull();
  });

  it('адрес с &, # и % экранируется в text', () => {
    const address = 'ул. Мира & 5 #3 100%';
    const view = expectView(buildMapView({ address, cityName: 'Махачкала' }));
    expect(view.embedUrl).toContain(encodeURIComponent(`${address}, Махачкала`));
    expect(view.embedUrl).not.toContain(' & ');
    expect(view.embedUrl).not.toContain(' #');
    expect(view.embedUrl).toContain('%25');
  });
});
