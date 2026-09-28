'use client';

import { useState, type FormEvent } from 'react';

import { ApiError, apiFetch } from '../../lib/api/client';

interface Props {
  targetUserId: string;
  conversationId?: string;
  onSubmitted?: () => void;
}

export function ReviewForm({ targetUserId, conversationId, onSubmitted }: Props) {
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (text.trim().length < 10) {
      setError('Текст отзыва — не менее 10 символов.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch(`/users/${encodeURIComponent(targetUserId)}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          rating,
          text: text.trim(),
          ...(conversationId ? { conversationId } : {}),
        }),
      });
      setDone(true);
      setText('');
      setRating(5);
      onSubmitted?.();
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.problem.detail || err.problem.title
          : (err as Error).message;
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-lg border border-success/30 bg-success/10 p-4 text-sm text-neutral-800">
        Отзыв отправлен. Если включена премодерация, он появится после проверки.
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <fieldset className="flex items-center gap-2">
        <legend className="sr-only">Оценка</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setRating(n)}
            aria-label={`${n} из 5`}
            aria-pressed={rating === n}
            className="text-2xl leading-none transition"
            style={{ color: n <= rating ? '#f59e0b' : '#d1d5db' }}
          >
            ★
          </button>
        ))}
      </fieldset>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        minLength={10}
        maxLength={2000}
        placeholder="Опишите опыт общения и сделки. Минимум 10 символов."
        className="w-full rounded-md border border-neutral-300 p-3 text-sm focus:border-neutral-500 focus:outline-none"
      />
      {error ? <div className="text-sm text-danger">{error}</div> : null}
      <button
        type="submit"
        disabled={submitting}
        className="self-start rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {submitting ? 'Отправка…' : 'Оставить отзыв'}
      </button>
    </form>
  );
}
