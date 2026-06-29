'use client';

import { useEffect } from 'react';

export default function UserProfileError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[users/[id]] render error', error);
  }, [error]);

  return (
    <main className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold text-slate-900">Профиль временно недоступен</h1>
      <p className="text-slate-600">
        Не удалось загрузить страницу продавца. Попробуйте обновить страницу через минуту.
      </p>
      <button
        type="button"
        onClick={reset}
        className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
      >
        Повторить
      </button>
    </main>
  );
}
