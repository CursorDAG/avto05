import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';

export const metadata: Metadata = {
  title: 'О проекте — Avto05.ru',
  description:
    'Avto05.ru — региональная доска объявлений по продаже автомобилей в Дагестане и на Северном Кавказе.',
  alternates: { canonical: '/about' },
  robots: { index: true, follow: true },
};

export default function AboutPage() {
  const t = useTranslations('static.about');
  const tc = useTranslations('static.common');

  return (
    <article className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <h1 className="text-2xl font-bold text-neutral-900 sm:text-3xl">{t('title')}</h1>
      <p className="mt-4 text-sm leading-relaxed text-neutral-700 sm:text-base">{t('lead')}</p>
      <p className="mt-4 text-sm leading-relaxed text-neutral-700 sm:text-base">{t('p1')}</p>
      <p className="mt-4 text-sm leading-relaxed text-neutral-700 sm:text-base">{t('p2')}</p>
      <p className="mt-4 text-sm leading-relaxed text-neutral-700 sm:text-base">{t('p3')}</p>

      <p className="mt-8 rounded-md bg-warning/10 px-4 py-3 text-xs italic text-warning sm:text-sm">
        {tc('draftNote')}
      </p>
    </article>
  );
}
