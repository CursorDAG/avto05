import type {
  BrandDto,
  BrandPopularDto,
  CategoryCountDto,
  ListingListItem,
  RegionDto,
} from '@avto05/types';
import {
  Boxes,
  Cog,
  Gauge,
  LayoutGrid,
  Sparkles,
  Wrench,
} from 'lucide-react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';


import { HeroFan } from './HeroFan';
import { HomeHeroSearch } from './HomeHeroSearch';
import { HomeShowcase } from './HomeShowcase';
import styles from './HomeV2.module.css';

import { BrandLogo } from '@/components/brand/BrandLogo';

interface HomeV2Props {
  regions: RegionDto[];
  brands: BrandDto[];
  brandTiles: BrandPopularDto[];
  categories: CategoryCountDto[];
  items: ListingListItem[];
  totalListings: number;
  defaultRegionIso: string;
}

export async function HomeV2({
  regions,
  brands,
  brandTiles,
  categories,
  items,
  totalListings,
  defaultRegionIso,
}: HomeV2Props) {
  const t = await getTranslations('home');
  const rootCategories = categories.filter((category) => !category.slug.includes('/'));
  const bySlug = new Map(rootCategories.map((category) => [category.slug, category]));
  const heroItems = items.slice(0, 3);
  const showcaseItems = items.slice(0, 8);

  const categoryTiles = [
    {
      key: 'used',
      label: t('v2.used'),
      icon: Gauge,
      iconClass: styles.iconBlue,
      count: bySlug.get('cars-used')?.listingCount ?? 0,
      href: bySlug.get('cars-used')
        ? `/search?categoryId=${encodeURIComponent(bySlug.get('cars-used')!.id)}`
        : '/search',
    },
    {
      key: 'new',
      label: t('v2.new'),
      icon: Sparkles,
      iconClass: styles.iconOrange,
      count: bySlug.get('cars-new')?.listingCount ?? 0,
      href: bySlug.get('cars-new')
        ? `/search?categoryId=${encodeURIComponent(bySlug.get('cars-new')!.id)}`
        : '/search',
    },
    {
      key: 'parts',
      label: t('v2.parts'),
      icon: Cog,
      iconClass: styles.iconGreen,
      count: bySlug.get('parts')?.listingCount ?? 0,
      href: '/parts',
    },
    {
      key: 'services',
      label: t('v2.services'),
      icon: Wrench,
      iconClass: styles.iconPurple,
      count: bySlug.get('services')?.listingCount ?? 0,
      href: bySlug.get('services')
        ? `/search?categoryId=${encodeURIComponent(bySlug.get('services')!.id)}`
        : '/search',
    },
    {
      key: 'dismantlers',
      label: t('v2.dismantlers'),
      icon: Boxes,
      iconClass: styles.iconRed,
      count: 0,
      href: '/dismantlers',
    },
    {
      key: 'all',
      label: t('v2.allCategories'),
      icon: LayoutGrid,
      iconClass: styles.iconGray,
      count: null,
      href: '/search',
    },
  ] as const;

  return (
    <div className={`${styles.page} pb-8`}>
      <h1 className="sr-only lg:hidden">{t('h1')}</h1>
      <section className={`${styles.shell} ${styles.heroSection}`}>
        <div className="pt-4 lg:pt-6">
          <div className={styles.hero}>
            <div className={styles.heroCopy}>
              <span className={styles.plate}>
                <span className={styles.plateCode} aria-hidden>
                  {t('hero.regionCode')}
                </span>
                <span className={styles.plateText}>{t('hero.badge')}</span>
              </span>
              <h1 className={styles.h1}>
                {t('hero.titleLead')}
                <br />
                {t('hero.titlePre')} <em className={styles.h1Accent}>{t('hero.titleAccent')}</em>
              </h1>
              <p className={styles.sub}>{t('hero.subtitle', { count: totalListings })}</p>
              <dl className={styles.stats}>
                <div>
                  <dt className="sr-only">{t('hero.statListings')}</dt>
                  <dd className={styles.statValue}>
                    {new Intl.NumberFormat('ru-RU').format(totalListings)}
                  </dd>
                  <p className={styles.statLabel}>
                    {t('categories.count', { count: totalListings })}
                  </p>
                </div>
                <div>
                  <dt className="sr-only">{t('hero.statBrands')}</dt>
                  <dd className={styles.statValue}>{brands.length}</dd>
                  <p className={styles.statLabel}>{t('hero.statBrands')}</p>
                </div>
                <div>
                  <dt className="sr-only">{t('hero.statCategories')}</dt>
                  <dd className={styles.statValue}>{rootCategories.length}</dd>
                  <p className={styles.statLabel}>
                    {t('v2.categoriesCount', { count: rootCategories.length })}
                  </p>
                </div>
              </dl>
            </div>

            <HeroFan items={heroItems} />
          </div>

          <div className={styles.searchWrap}>
            <HomeHeroSearch regions={regions} brands={brands} defaultRegionIso={defaultRegionIso} />
          </div>
        </div>
      </section>

      <section className={`${styles.shell} ${styles.categoriesSection}`}>
        <div className={styles.section}>
          <div className={styles.sectionHead}>
            <div>
              <h2 className={styles.h2}>{t('v2.categoriesTitle')}</h2>
              <p className={styles.sectionSub}>{t('v2.categoriesSubtitle')}</p>
            </div>
            <Link prefetch={false} href="/search" className={styles.more}>
              {t('v2.allCategories')} →
            </Link>
          </div>

          <div className={styles.cats}>
            {categoryTiles.map((tile) => {
              const Icon = tile.icon;
              return (
                <Link key={tile.key} prefetch={false} href={tile.href} className={styles.cat}>
                  <span className={`${styles.catIcon} ${tile.iconClass}`}>
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className={styles.catTitle}>{tile.label}</span>
                  <span className={styles.catCount}>
                    {tile.count === null
                      ? t('v2.allCategories')
                      : t('categories.count', { count: tile.count })}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className={`${styles.shell} ${styles.showcaseSection}`}>
        <div className={styles.section}>
          <div className={styles.sectionHead}>
            <div>
              <h2 className={styles.h2}>
                <span className="lg:hidden">{t('mobile.title')}</span>
                <span className="hidden lg:inline">{t('v2.showcaseTitle')}</span>
              </h2>
              <p className={`${styles.sectionSub} hidden lg:block`}>
                {t('v2.showcaseSubtitle')}
              </p>
            </div>
            <Link prefetch={false} href="/search" className={styles.more}>
              <span className="lg:hidden">{t('mobile.viewAll')} →</span>
              <span className="hidden lg:inline">{t('v2.viewAll')} →</span>
            </Link>
          </div>
          <HomeShowcase initialItems={showcaseItems} />
        </div>
      </section>

      <section className={`${styles.shell} ${styles.brandsSectionWrap}`}>
        <div className={styles.brandsSection}>
          <div className={styles.panel}>
            <div className={styles.brandsHead}>
              <span>{t('v2.brandsTitle')}</span>
              <Link prefetch={false} href="/brands">{t('v2.brandsViewAll')} →</Link>
            </div>
            <div className={styles.brandsRow}>
              {brandTiles.slice(0, 10).map((brand) => (
                <Link
                  key={brand.id}
                  prefetch={false}
                  href={
                    // Виртуальные марки (без записи в каталоге) не имеют brandId —
                    // для них ведём на текстовый поиск по названию.
                    brand.id.startsWith('home-')
                      ? `/search?q=${encodeURIComponent(brand.name)}`
                      : `/search?brandId=${encodeURIComponent(brand.id)}`
                  }
                  className={styles.brandCell}
                  title={brand.name}
                >
                  <BrandLogo slug={brand.slug} name={brand.name} className={styles.brandLogo} />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className={`${styles.shell} ${styles.trustSectionWrap}`}>
        <div className={styles.trustSection}>
          <div className={styles.trustPanel}>
            <div>
              <h2 className={styles.trustLead}>{t('v2.trustTitle')}</h2>
              <p className={styles.trustLeadSub}>{t('v2.trustSubtitle')}</p>
            </div>
            {[
              { tag: t('v2.trust1Tag'), title: t('v2.trust1Title'), text: t('v2.trust1Text') },
              { tag: t('v2.trust2Tag'), title: t('v2.trust2Title'), text: t('v2.trust2Text') },
              { tag: t('v2.trust3Tag'), title: t('v2.trust3Title'), text: t('v2.trust3Text') },
            ].map((item) => (
              <div key={item.tag}>
                <span className={styles.trustTag}>{item.tag}</span>
                <p className={styles.trustItemTitle}>{item.title}</p>
                <p className={styles.trustItemText}>{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={`${styles.shell} ${styles.ctaSectionWrap}`}>
        <div className={styles.ctaSection}>
          <div className={styles.ctaBand}>
            <div className="min-w-0 flex-1">
              <h2 className={styles.ctaTitle}>{t('v2.ctaTitle')}</h2>
              <p className={styles.ctaText}>{t('v2.ctaText', { count: totalListings })}</p>
            </div>
            <Link
              href="/listing/new"
              className={styles.ctaBtn}
            >
              {t('v2.ctaButton')}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
