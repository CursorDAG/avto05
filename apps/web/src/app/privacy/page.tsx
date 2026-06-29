import type { Metadata } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

export const metadata: Metadata = {
  title: 'Политика обработки персональных данных — Avto05.ru',
  description:
    'Как Avto05.ru обрабатывает персональные данные пользователей: цели, категории, сроки хранения, права субъекта.',
  alternates: { canonical: '/privacy' },
  robots: { index: true, follow: true },
};

const SECTIONS = [
  'operator',
  'purposes',
  'categories',
  'basis',
  'retention',
  'thirdParties',
  'rights',
] as const;

export default function PrivacyPage() {
  const t = useTranslations('static.privacy');
  const tc = useTranslations('static.common');

  return (
    <article className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <h1 className="text-2xl font-bold text-neutral-900 sm:text-3xl">{t('title')}</h1>
      <p className="mt-4 text-sm leading-relaxed text-neutral-700 sm:text-base">{t('lead')}</p>

      {SECTIONS.map((key) => (
        <section key={key} className="mt-6">
          <h2 className="text-lg font-semibold text-neutral-900 sm:text-xl">
            {t(`${key}.title`)}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-neutral-700 sm:text-base">
            {t(`${key}.body`)}
          </p>
        </section>
      ))}

      <section className="mt-6">
        <h2 className="text-lg font-semibold text-neutral-900 sm:text-xl">
          {t('cookies.title')}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-neutral-700 sm:text-base">
          {t('cookies.body')}{' '}
          <Link
            href="/legal/cookies"
            className="font-medium text-brand-red-600 underline-offset-2 hover:underline"
          >
            {t('cookies.link')}
          </Link>
          .
        </p>
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-semibold text-neutral-900 sm:text-xl">
          {t('contactsTitle')}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-neutral-700 sm:text-base">
          {t('contactsBody')}
        </p>
      </section>

      <p className="mt-8 rounded-md bg-warning/10 px-4 py-3 text-xs italic text-warning sm:text-sm">
        {tc('draftNote')}
      </p>
    </article>
  );
}
