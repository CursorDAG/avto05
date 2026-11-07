'use client';

import { Button } from '@avto05/ui';
import { Flag } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { apiFetch, ApiError } from '@/lib/api/client';

const REASONS: Record<'LISTING' | 'USER' | 'REVIEW', ReadonlyArray<string>> = {
  LISTING: ['SPAM', 'FRAUD', 'WRONG_CATEGORY', 'PROHIBITED', 'DUPLICATE', 'OTHER'],
  USER: ['SPAM', 'FRAUD', 'INSULT', 'OTHER'],
  REVIEW: ['SPAM', 'INSULT', 'FAKE', 'OTHER'],
};

interface ReportButtonProps {
  targetType: 'LISTING' | 'USER' | 'REVIEW';
  targetId: string;
  // Компактный вариант для карточек отзывов.
  className?: string;
}

// Жалоба на объявление/пользователя/отзыв: модалка с причиной и комментарием.
// Одна жалоба на объект от пользователя — повтор вернёт 409.
export function ReportButton({ targetType, targetId, className }: ReportButtonProps) {
  const t = useTranslations('report');
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>(REASONS[targetType][0] ?? 'OTHER');
  const [comment, setComment] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'auth' | 'duplicate' | 'error'>(
    'idle',
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  async function submit(): Promise<void> {
    setState('sending');
    try {
      await apiFetch('/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType,
          targetId,
          reason,
          ...(comment.trim() ? { comment: comment.trim() } : {}),
        }),
      });
      setState('sent');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) return setState('auth');
        if (err.status === 409) return setState('duplicate');
      }
      setState('error');
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setState('idle');
          setOpen(true);
        }}
        className={
          className ??
          'inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-danger-700'
        }
      >
        <Flag className="h-3.5 w-3.5" aria-hidden />
        {t('link')}
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 sm:items-center">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-title"
            className="w-full max-w-md rounded-lg bg-white p-5 shadow-lg"
          >
            <h2 id="report-title" className="text-lg font-semibold text-neutral-900">
              {t(`title.${targetType}`)}
            </h2>

            {state === 'sent' ? (
              <div className="mt-3">
                <p className="text-sm text-success-800">{t('sent')}</p>
                <Button variant="ghost" size="sm" className="mt-4" onClick={() => setOpen(false)}>
                  {t('close')}
                </Button>
              </div>
            ) : state === 'auth' ? (
              <div className="mt-3">
                <p className="text-sm text-neutral-700">{t('authRequired')}</p>
                <Button asChild variant="primary" size="sm" className="mt-4">
                  <Link href="/login">{t('login')}</Link>
                </Button>
              </div>
            ) : (
              <>
                <p className="mt-1 text-sm text-neutral-600">{t('subtitle')}</p>

                {state === 'duplicate' ? (
                  <p className="mt-3 rounded-md bg-warning-50 px-3 py-2 text-sm text-warning-900">
                    {t('duplicate')}
                  </p>
                ) : null}
                {state === 'error' ? (
                  <p role="alert" className="mt-3 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
                    {t('error')}
                  </p>
                ) : null}

                <fieldset className="mt-4 flex flex-col gap-2">
                  <legend className="mb-1 text-xs font-medium uppercase text-neutral-500">
                    {t('reasonLabel')}
                  </legend>
                  {REASONS[targetType].map((value) => (
                    <label key={value} className="flex items-center gap-2 text-sm text-neutral-800">
                      <input
                        type="radio"
                        name="report-reason"
                        value={value}
                        checked={reason === value}
                        onChange={() => setReason(value)}
                        className="h-4 w-4 accent-brand-red-500"
                      />
                      {t(`reasons.${value}`)}
                    </label>
                  ))}
                </fieldset>

                <label className="mt-3 flex flex-col gap-1 text-sm">
                  <span className="text-neutral-700">{t('commentLabel')}</span>
                  <textarea
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    maxLength={2000}
                    rows={3}
                    placeholder={t('commentPlaceholder')}
                    className="rounded-md border border-neutral-200 px-3 py-2 text-sm"
                  />
                </label>

                <div className="mt-4 flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
                    {t('cancel')}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={state === 'sending'}
                    onClick={() => void submit()}
                  >
                    {state === 'sending' ? t('sending') : t('submit')}
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
