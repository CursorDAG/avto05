import { Button, Logo } from '@avto05/ui';
import { LogIn, PlusCircle } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { SearchBar } from './SearchBar';

import { CompareBadge } from '@/components/compare/CompareBadge';

export function Header() {
  const t = useTranslations('header.actions');

  return (
    <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white/95 backdrop-blur">
      <div className="container-content flex h-16 items-center gap-4">
        <Link href="/" aria-label="Avto05.ru" className="shrink-0">
          <Logo width={154} />
        </Link>

        <div className="hidden flex-1 md:block">
          <SearchBar />
        </div>

        <div className="ml-auto flex items-center gap-2">
          <CompareBadge />
          <Link
            href="/login"
            aria-label={t('login')}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md text-neutral-700 hover:bg-neutral-100 active:bg-neutral-200 sm:hidden"
          >
            <LogIn className="h-5 w-5" />
          </Link>
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link href="/login">{t('login')}</Link>
          </Button>
          <Button
            asChild
            variant="primary"
            size="sm"
            className="h-10 w-10 p-0 sm:h-8 sm:w-auto sm:px-3"
          >
            <Link href="/listing/new" aria-label={t('post')} title={t('post')}>
              <PlusCircle className="h-5 w-5 sm:hidden" aria-hidden />
              <span className="hidden sm:inline">{t('post')}</span>
            </Link>
          </Button>
        </div>
      </div>

      <div className="container-content pb-3 md:hidden">
        <SearchBar />
      </div>
    </header>
  );
}
