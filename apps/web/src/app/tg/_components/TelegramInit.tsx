'use client';

import { useEffect } from 'react';

import {
  applyThemeToCssVars,
  getTelegramWebApp,
  initWebApp,
} from '@/lib/telegram';

export function TelegramInit() {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.tg = '1';
    document.body.classList.add('tg-miniapp');

    const app = initWebApp();
    applyThemeToCssVars(app);

    let onTheme: (() => void) | null = null;
    const instance = getTelegramWebApp();
    if (instance) {
      onTheme = () => applyThemeToCssVars(instance);
      instance.onEvent('themeChanged', onTheme);
      if (instance.setBackgroundColor) {
        try {
          instance.setBackgroundColor(
            instance.themeParams?.bg_color ?? '#ffffff',
          );
        } catch {
          // noop
        }
      }
    }

    return () => {
      delete root.dataset.tg;
      document.body.classList.remove('tg-miniapp');
      if (instance && onTheme) {
        instance.offEvent('themeChanged', onTheme);
      }
    };
  }, []);

  return null;
}
