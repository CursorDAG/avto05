import type { BrandDto } from '@avto05/types';
import type { Metadata } from 'next';
import Link from 'next/link';

import { BrandLogo } from '@/components/brand/BrandLogo';
import { publicEnv } from '@/lib/env';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'Марки автомобилей — Avto05.ru',
  description:
    'Все марки автомобилей на Avto05.ru: LADA, Toyota, Hyundai, Kia, BMW, Mercedes-Benz и другие. Переходите к объявлениям марки в Дагестане и СКФО.',
  alternates: { canonical: '/brands' },
};

interface ItemsResponse<T> {
  items: T[];
}

async function fetchBrands(): Promise<BrandDto[]> {
  const apiBase = publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '').replace(
    'http://localhost',
    'http://127.0.0.1',
  );
  try {
    const res = await fetch(`${apiBase}/catalog/brands`, {
      headers: { accept: 'application/json' },
      next: { revalidate },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as ItemsResponse<BrandDto>;
    return data.items ?? [];
  } catch {
    return [];
  }
}

export default async function BrandsPage() {
  // Порядок задаёт API: для Дагестана китайские марки идут первыми.
  const brands = await fetchBrands();

  return (
    <div className="container-content py-6 sm:py-8">
      <nav aria-label="breadcrumb" className="mb-4 text-sm text-neutral-500">
        <Link href="/" className="hover:text-neutral-900">
          Главная
        </Link>
        <span className="mx-1.5 text-neutral-300">›</span>
        <span className="text-neutral-900">Марки</span>
      </nav>

      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight text-neutral-900 sm:text-4xl">
          Марки автомобилей
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-neutral-500">
          {brands.length} марок в каталоге. Выберите марку, чтобы посмотреть объявления в Дагестане
          и на Северном Кавказе.
        </p>
      </header>

      {brands.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
          Каталог марок временно недоступен — попробуйте обновить страницу.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {brands.map((brand) => (
            <Link
              key={brand.id}
              prefetch={false}
              href={`/search?brandId=${encodeURIComponent(brand.id)}`}
              className="group flex min-h-16 items-center gap-3 rounded-xl border border-neutral-200 bg-white px-3 py-2.5 transition-colors hover:border-theme-blue-300 hover:bg-theme-blue-50/40"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-neutral-50 p-1">
                <BrandLogo
                  slug={brand.slug}
                  name={brand.name}
                  className="h-7 w-7 object-contain opacity-80 grayscale transition group-hover:opacity-100 group-hover:grayscale-0"
                />
              </span>
              <span className="min-w-0 truncate text-sm font-medium text-neutral-900">
                {brand.name}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
