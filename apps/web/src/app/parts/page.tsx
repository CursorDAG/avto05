// [track-W13] Витрина каталога запчастей: 16 категорий первого уровня
// + быстрый переход в /search?kind=PART&partCategorySlug=…
import type { CategoryNodeDto } from '@avto05/types';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { PartsCategoryCard } from '@/components/parts/PartsCategoryCard';
import { publicEnv } from '@/lib/env';

interface CategoryTreeResponse {
  items: CategoryNodeDto[];
}

function getServerApiBase(): string {
  const raw = publicEnv.NEXT_PUBLIC_API_URL.replace(/\/$/, '');
  return raw.replace(/^(https?:\/\/)localhost(?=[:/])/i, '$1127.0.0.1');
}

async function fetchPartsTree(): Promise<CategoryNodeDto | null> {
  try {
    const res = await fetch(`${getServerApiBase()}/categories`, {
      headers: { 'x-client': 'web-ssr' },
      next: { revalidate: 300 },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as CategoryTreeResponse;
    for (const node of json.items) {
      if (node.slug === 'parts') return node;
    }
    return null;
  } catch {
    return null;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('parts.catalog');
  return {
    title: `${t('title')} — Avto05.ru`,
    description: t('subtitle'),
    alternates: { canonical: '/parts' },
  };
}

export default async function PartsCatalogPage() {
  const root = await fetchPartsTree();
  const t = await getTranslations('parts.catalog');
  const tCats = await getTranslations('parts.catalog.categories');

  function labelFor(slug: string, fallback: string): string {
    const leaf = slug.split('/').pop() ?? slug;
    try {
      return tCats(leaf);
    } catch {
      return fallback;
    }
  }

  return (
    <main className="container-content py-8 lg:py-12">
      <nav aria-label="breadcrumb" className="mb-3 text-sm text-neutral-500">
        <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <li>
            <Link href="/" className="hover:text-neutral-700">
              Главная
            </Link>
          </li>
          <li aria-hidden className="text-neutral-300">
            ›
          </li>
          <li className="text-neutral-700">{t('title')}</li>
        </ol>
      </nav>

      <header className="mb-8">
        <h1 className="text-2xl font-semibold text-neutral-900 sm:text-3xl">{t('title')}</h1>
        <p className="mt-1 text-sm text-neutral-600 sm:text-base">{t('subtitle')}</p>
      </header>

      {!root || root.children.length === 0 ? (
        <p className="rounded-md border border-dashed border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
          {t('empty')}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 md:gap-4">
          {root.children.map((cat) => (
            <PartsCategoryCard
              key={cat.slug}
              slug={cat.slug}
              label={labelFor(cat.slug, cat.name)}
              href={`/search?kind=PART&partCategorySlug=${encodeURIComponent(cat.slug)}`}
            />
          ))}
        </div>
      )}
    </main>
  );
}
