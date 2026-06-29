import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';

export const metadata: Metadata = {
  title: 'Использование cookies',
  description:
    'Какие cookies использует Avto05.ru, для чего они нужны и как ими управлять.',
  alternates: { canonical: '/legal/cookies' },
};

export default function CookiesPolicyPage() {
  const t = useTranslations('cookie.policy');

  return (
    <article className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <h1 className="text-2xl font-bold text-neutral-900 sm:text-3xl">{t('title')}</h1>
      <p className="mt-4 text-sm leading-relaxed text-neutral-700 sm:text-base">{t('intro')}</p>

      <section className="mt-8">
        <h2 className="text-lg font-semibold text-neutral-900 sm:text-xl">
          {t('sections.essential.title')}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-neutral-700 sm:text-base">
          {t('sections.essential.body')}
        </p>
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-semibold text-neutral-900 sm:text-xl">
          {t('sections.analytics.title')}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-neutral-700 sm:text-base">
          {t('sections.analytics.body')}
        </p>
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-semibold text-neutral-900 sm:text-xl">
          {t('sections.partners.title')}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-neutral-700 sm:text-base">
          {t('sections.partners.body')}
        </p>
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-semibold text-neutral-900 sm:text-xl">
          {t('sections.personalization.title')}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-neutral-700 sm:text-base">
          {t('sections.personalization.body')}
        </p>
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-semibold text-neutral-900 sm:text-xl">
          {t('sections.manage.title')}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-neutral-700 sm:text-base">
          {t('sections.manage.body')}
        </p>
      </section>
    </article>
  );
}
