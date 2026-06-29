import Link from 'next/link';
import { useTranslations } from 'next-intl';

export default function ListingNotFound() {
  const t = useTranslations('listing.detail.notFound');
  return (
    <main className="container-content flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
      <h1 className="text-3xl font-bold text-neutral-900">{t('title')}</h1>
      <p className="mt-3 max-w-md text-neutral-600">{t('body')}</p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center justify-center rounded-md bg-brand-red-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
      >
        {t('home')}
      </Link>
    </main>
  );
}
