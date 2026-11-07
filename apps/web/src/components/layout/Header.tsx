import { PlusCircle } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { AccountMenu } from './AccountMenu';
import { CitySelector } from './CitySelector';

import { CompareBadge } from '@/components/compare/CompareBadge';

export function Header() {
  const t = useTranslations('header.actions');

  return (
    <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white/95 backdrop-blur lg:border-0 lg:bg-transparent lg:pt-3">
      <div className="container-content">
        <div className="flex h-16 items-center gap-3 md:h-20 md:gap-4 lg:h-16 lg:gap-5 lg:rounded-full lg:border lg:border-neutral-200 lg:bg-white/90 lg:px-3 lg:shadow-lg">
        <Link href="/" aria-label="Avto05.ru" className="shrink-0">
          {/* Размеры заданы явно: на старых Safari `width: auto` у <img>
              с фиксированной высотой схлопывался в 0, и логотип исчезал. */}
          <Image
            src="/logo-horizontal.png"
            alt="AVTO05"
            width={180}
            height={48}
            priority
            sizes="91px"
            style={{ width: 91, height: 28 }}
          />
        </Link>

        <nav
          aria-label="Основная навигация"
          className="hidden items-center gap-5 text-sm font-medium text-neutral-600 xl:flex"
        >
          <Link prefetch={false} href="/search" className="transition-colors hover:text-neutral-900">
            Купить
          </Link>
          <Link prefetch={false} href="/listing/new" className="transition-colors hover:text-neutral-900">
            Продать
          </Link>
          <Link prefetch={false} href="/parts" className="transition-colors hover:text-neutral-900">
            Запчасти
          </Link>
          <Link prefetch={false} href="/dismantlers" className="transition-colors hover:text-neutral-900">
            Разборки
          </Link>
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <CitySelector />
          <CompareBadge />
          <AccountMenu />
          <Link
            prefetch={false}
            href="/listing/new"
            aria-label={t('post')}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-theme-blue-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-theme-blue-800"
          >
            <PlusCircle className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">{t('postShort')}</span>
          </Link>
        </div>
        </div>
      </div>

      {/* Тонкая полоса цветов логотипа (синий → зелёный) вместо плоской
          границы: связывает шапку с горным знаком, не добавляя «красного». */}
      <span
        aria-hidden
        className="brand-hairline pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-brand-accent-500/60 via-theme-green-500/70 to-brand-accent-500/60 lg:hidden"
      />
    </header>
  );
}
