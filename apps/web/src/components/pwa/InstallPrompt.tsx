'use client';

import { Button } from '@avto05/ui';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

const VISITS_KEY = 'avto05:visits';
const DISMISSED_KEY = 'avto05:install-prompt:dismissed';
const DISMISS_WINDOW_DAYS = 7;
const MIN_VISITS = 3;

function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isSafari;
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia?.('(display-mode: standalone)').matches) return true;
  return (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function readDismissedUntil(): number {
  try {
    const raw = localStorage.getItem(DISMISSED_KEY);
    return raw ? Number(raw) || 0 : 0;
  } catch {
    return 0;
  }
}

function bumpVisits(): number {
  try {
    const prev = Number(localStorage.getItem(VISITS_KEY) ?? '0') || 0;
    const next = prev + 1;
    localStorage.setItem(VISITS_KEY, String(next));
    return next;
  } catch {
    return MIN_VISITS;
  }
}

export function InstallPrompt() {
  const t = useTranslations('pwa.install');
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [mode, setMode] = useState<'native' | 'ios'>('native');

  useEffect(() => {
    if (isStandalone()) return;

    const dismissedUntil = readDismissedUntil();
    if (Date.now() < dismissedUntil) return;

    const visits = bumpVisits();
    if (visits < MIN_VISITS) return;

    if (isIosSafari()) {
      setMode('ios');
      setVisible(true);
      return;
    }

    function onBeforeInstall(event: Event): void {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
      setMode('native');
      setVisible(true);
    }

    function onInstalled(): void {
      setVisible(false);
      setDeferred(null);
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  function dismiss(): void {
    try {
      const until = Date.now() + DISMISS_WINDOW_DAYS * 24 * 60 * 60 * 1000;
      localStorage.setItem(DISMISSED_KEY, String(until));
    } catch {
      /* ignore quota/private-mode */
    }
    setVisible(false);
  }

  async function install(): Promise<void> {
    if (!deferred) return;
    try {
      await deferred.prompt();
      await deferred.userChoice;
    } finally {
      setDeferred(null);
      setVisible(false);
    }
  }

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label={t('title')}
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md rounded-xl border border-neutral-200 bg-white p-4 shadow-lg sm:inset-x-auto sm:right-6"
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label={t('dismiss')}
        className="absolute right-2 top-2 rounded-full p-1 text-neutral-500 hover:bg-neutral-100"
      >
        <X className="h-4 w-4" />
      </button>
      <div className="pr-6">
        <h2 className="text-base font-semibold text-neutral-900">
          {mode === 'ios' ? t('iosTitle') : t('title')}
        </h2>
        <p className="mt-1 text-sm text-neutral-600">
          {mode === 'ios' ? t('iosSubtitle') : t('subtitle')}
        </p>
      </div>
      <div className="mt-3 flex gap-2">
        {mode === 'native' ? (
          <>
            <Button variant="primary" size="sm" onClick={install}>
              {t('install')}
            </Button>
            <Button variant="ghost" size="sm" onClick={dismiss}>
              {t('later')}
            </Button>
          </>
        ) : (
          <Button variant="secondary" size="sm" onClick={dismiss}>
            {t('later')}
          </Button>
        )}
      </div>
    </div>
  );
}
