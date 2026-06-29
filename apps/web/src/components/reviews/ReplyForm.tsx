'use client';

import type { ReviewDto } from '@avto05/types';
import { useState, type FormEvent } from 'react';

import { ApiError } from '../../lib/api/client';
import { reviewsApi } from '../../lib/api/reviews';

interface Props {
  reviewId: string;
  initialText?: string | null;
  onCancel: () => void;
  onSaved: (review: ReviewDto) => void;
}

export function ReplyForm({ reviewId, initialText, onCancel, onSaved }: Props) {
  const [text, setText] = useState(initialText ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = text.trim();
  const isValid = trimmed.length >= 5 && trimmed.length <= 2000;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isValid || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await reviewsApi.replyTo(reviewId, trimmed);
      onSaved(updated);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.problem.detail || err.problem.title);
      } else {
        setError('Не удалось отправить ответ. Попробуйте ещё раз.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-2">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Ваш ответ на отзыв..."
        rows={3}
        maxLength={2000}
        className="w-full resize-y rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-brand-red-500 focus:outline-none focus:ring-2 focus:ring-brand-red-200"
        disabled={submitting}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-neutral-400 tnum">
          {trimmed.length}/2000 (мин. 5)
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="rounded-md border border-neutral-200 px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={!isValid || submitting}
            className="rounded-md bg-brand-red-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-red-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Отправка...' : 'Отправить'}
          </button>
        </div>
      </div>
      {error ? <p className="text-xs text-danger">{error}</p> : null}
    </form>
  );
}
