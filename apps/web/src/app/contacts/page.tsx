import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';

export const metadata: Metadata = {
  title: 'Контакты — Avto05.ru',
  description:
    'Как связаться с командой Avto05.ru: email поддержки и время работы.',
  alternates: { canonical: '/contacts' },
  robots: { index: true, follow: true },
};

const SUPPORT_EMAIL = 'support@avto05.ru';

export default function ContactsPage() {
  const t = useTranslations('static.contacts');
  const tc = useTranslations('static.common');

  return (
    <article className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <h1 className="text-2xl font-bold text-neutral-900 sm:text-3xl">{t('title')}</h1>
      <p className="mt-4 text-sm leading-relaxed text-neutral-700 sm:text-base">{t('lead')}</p>

      <section className="mt-8">
        <h2 className="text-lg font-semibold text-neutral-900 sm:text-xl">{t('emailTitle')}</h2>
        <p className="mt-2 text-sm leading-relaxed text-neutral-700 sm:text-base">
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="font-medium text-brand-red-600 underline-offset-2 hover:underline"
          >
            {SUPPORT_EMAIL}
          </a>
        </p>
        <p className="mt-1 text-sm leading-relaxed text-neutral-600">
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="inline-flex items-center text-sm text-brand-red-600 underline-offset-2 hover:underline"
          >
            {t('emailCta')}
          </a>
        </p>
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-semibold text-neutral-900 sm:text-xl">{t('hoursTitle')}</h2>
        <p className="mt-2 text-sm leading-relaxed text-neutral-700 sm:text-base">
          {t('hoursValue')}
        </p>
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-semibold text-neutral-900 sm:text-xl">{t('formTitle')}</h2>
        <p className="mt-2 text-sm leading-relaxed text-neutral-700 sm:text-base">
          {t('formBody')}
        </p>
      </section>

      <p className="mt-8 rounded-md bg-warning/10 px-4 py-3 text-xs italic text-warning sm:text-sm">
        {tc('draftNote')}
      </p>
    </article>
  );
}
