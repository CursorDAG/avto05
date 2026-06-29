'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

interface DescriptionBlockProps {
  description: string;
}

const COLLAPSE_THRESHOLD = 500;

export function DescriptionBlock({ description }: DescriptionBlockProps) {
  const t = useTranslations('listing.detail.description');
  const [expanded, setExpanded] = useState(false);
  const long = description.length > COLLAPSE_THRESHOLD;
  const visible = !long || expanded ? description : `${description.slice(0, COLLAPSE_THRESHOLD)}…`;

  return (
    <section aria-labelledby="description-title" className="rounded-lg border border-neutral-200 bg-white p-5">
      <h2 id="description-title" className="mb-3 text-lg font-semibold text-neutral-900">
        {t('title')}
      </h2>
      <div className="whitespace-pre-line text-base leading-relaxed text-neutral-800">{visible}</div>
      {long ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-3 text-sm font-semibold text-brand-red-600 transition hover:text-brand-red-700 focus-visible:outline-none focus-visible:underline"
        >
          {expanded ? t('collapse') : t('expand')}
        </button>
      ) : null}
    </section>
  );
}
