'use client';

import type { BrandPopularDto, CityPopularDto, CategoryCountDto } from '@avto05/types';

import { ThemedHomeBrandTile } from '@/app/_components/ThemedHomeBrandTile';
import { ThemedHomeCategoryTile } from '@/app/_components/ThemedHomeCategoryTile';
import { ThemedHomeCityChip } from '@/app/_components/ThemedHomeCityChip';
import { ThemedSectionLink } from '@/components/theme/ThemedSectionLink';
import { useTheme } from '@/contexts/ThemeContext';

interface ThemePreviewProps {
  brands: BrandPopularDto[];
  cities: CityPopularDto[];
  categories: CategoryCountDto[];
}

export function ThemePreview({ brands, cities, categories }: ThemePreviewProps) {
  const { theme } = useTheme();

  return (
    <div className="container-content py-10">
      <div className="mb-8 rounded-lg border border-neutral-200 bg-white p-6 shadow-sm">
        <h2 className="mb-2 text-2xl font-bold text-neutral-900">
          {theme === 'mountains' ? '🏔️ Тема "Горы Кавказа"' : '🎨 Стандартная тема'}
        </h2>
        <p className="text-neutral-600">
          {theme === 'mountains'
            ? 'Цвета из нового логотипа: синий #0B6AB7, красный #C8102E, зелёный #00843D'
            : 'Текущая цветовая схема: синий #0E6E9F (из логотипа), серебро, зелёный акцент'}
        </p>
      </div>

      {/* Популярные марки */}
      <section className="mb-10">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-2xl font-bold text-neutral-900">Популярные марки</h2>
          <ThemedSectionLink href="/search">Все марки</ThemedSectionLink>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {brands.slice(0, 6).map((brand) => (
            <ThemedHomeBrandTile key={brand.id} brand={brand} />
          ))}
        </div>
      </section>

      {/* Популярные города */}
      <section className="mb-10">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-2xl font-bold text-neutral-900">Популярные города</h2>
          <ThemedSectionLink href="/search">Все города</ThemedSectionLink>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cities.slice(0, 6).map((city, idx) => (
            <ThemedHomeCityChip key={city.id} city={city} featured={idx < 2} />
          ))}
        </div>
      </section>

      {/* Категории */}
      <section>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-2xl font-bold text-neutral-900">Категории</h2>
          <ThemedSectionLink href="/search">Все категории</ThemedSectionLink>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.slice(0, 3).map((category) => (
            <ThemedHomeCategoryTile key={category.id} category={category} />
          ))}
        </div>
      </section>
    </div>
  );
}
