'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

export function ServiceWorkerRegister() {
  const t = useTranslations('pwa.update');
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const userTriggeredUpdate = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV !== 'production') return;

    let cancelled = false;

    async function register(): Promise<void> {
      try {
        const existing = await navigator.serviceWorker.getRegistration('/');
        const reg = existing ?? (await navigator.serviceWorker.register('/sw.js', { scope: '/' }));
        if (cancelled) return;

        if (reg.waiting) setWaitingWorker(reg.waiting);

        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              setWaitingWorker(installing);
            }
          });
        });

        // controllerchange reload только после того, как пользователь принял обновление
        // (SKIP_WAITING). На первой установке SW в свежей вкладке clients.claim() тоже
        // триггерит controllerchange — это spurious reload, который ломает e2e.
        let reloading = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (!userTriggeredUpdate.current) return;
          if (reloading) return;
          reloading = true;
          window.location.reload();
        });
      } catch (err) {
        console.error('[pwa] service worker registration failed', err);
      }
    }

    void register();
    return () => {
      cancelled = true;
    };
  }, []);

  function applyUpdate(): void {
    if (!waitingWorker) return;
    userTriggeredUpdate.current = true;
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    setWaitingWorker(null);
  }

  if (!waitingWorker) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white px-4 py-3 shadow-lg sm:inset-x-auto sm:right-6"
    >
      <span className="text-sm font-medium text-neutral-900">{t('available')}</span>
      <button
        type="button"
        onClick={applyUpdate}
        className="rounded-md bg-brand-red-500 px-3 py-2 text-sm font-medium text-white hover:bg-brand-red-600"
      >
        {t('reload')}
      </button>
    </div>
  );
}
