import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';

export const metadata: Metadata = {
  title: 'Правила пользования сервисом — Avto05.ru',
  description:
    'Правила размещения объявлений и использования Avto05.ru: что можно, что нельзя, модерация, ответственность.',
  alternates: { canonical: '/rules' },
  robots: { index: true, follow: true },
};

export default function RulesPage() {
  const t = useTranslations('static.rules');
  const tc = useTranslations('static.common');

  const sections = ['allowed', 'forbidden', 'moderation', 'age', 'liability'] as const;

  return (
    <article className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <h1 className="text-2xl font-bold text-neutral-900 sm:text-3xl">{t('title')}</h1>
      <p className="mt-4 text-sm leading-relaxed text-neutral-700 sm:text-base">{t('lead')}</p>

      {sections.map((key) => (
        <section key={key} className="mt-6">
          <h2 className="text-lg font-semibold text-neutral-900 sm:text-xl">
            {t(`${key}.title`)}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-neutral-700 sm:text-base">
            {t(`${key}.body`)}
          </p>
        </section>
      ))}

      <p className="mt-8 rounded-md bg-warning/10 px-4 py-3 text-xs italic text-warning sm:text-sm">
        {tc('draftNote')}
      </p>
    </article>
  );
}
