'use client';

import { useEffect, useRef, useState } from 'react';

import { Button } from './Button';

declare global {
  interface Window {
    smartCaptcha?: {
      render: (
        container: HTMLElement,
        opts: { sitekey: string; callback?: (token: string) => void; hl?: string; invisible?: boolean },
      ) => number;
      reset?: (id?: number) => void;
      destroy?: (id: number) => void;
    };
  }
}

export interface CaptchaWidgetProps {
  siteKey?: string;
  onToken: (token: string) => void;
  devSkipLabel?: string;
  className?: string;
}

const SCRIPT_SRC = 'https://smartcaptcha.yandexcloud.net/captcha.js';

export function CaptchaWidget({
  siteKey,
  onToken,
  devSkipLabel = '[dev] пропустить капчу',
  className,
}: CaptchaWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<number | null>(null);
  const [scriptLoaded, setScriptLoaded] = useState(false);

  useEffect(() => {
    if (!siteKey) return;
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
    if (existing) {
      if (window.smartCaptcha) setScriptLoaded(true);
      else existing.addEventListener('load', () => setScriptLoaded(true), { once: true });
      return;
    }
    const s = document.createElement('script');
    s.src = SCRIPT_SRC;
    s.async = true;
    s.defer = true;
    s.addEventListener('load', () => setScriptLoaded(true), { once: true });
    document.head.appendChild(s);
  }, [siteKey]);

  useEffect(() => {
    if (!siteKey || !scriptLoaded || !containerRef.current || !window.smartCaptcha) return;
    if (widgetIdRef.current !== null) return;
    widgetIdRef.current = window.smartCaptcha.render(containerRef.current, {
      sitekey: siteKey,
      hl: 'ru',
      callback: (token) => onToken(token),
    });
    return () => {
      if (widgetIdRef.current !== null && window.smartCaptcha?.destroy) {
        window.smartCaptcha.destroy(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, scriptLoaded, onToken]);

  if (!siteKey) {
    return (
      <Button
        type="button"
        variant="ghost"
        onClick={() => onToken('dev-token')}
        className={className}
      >
        {devSkipLabel}
      </Button>
    );
  }
  return <div ref={containerRef} className={className} />;
}
