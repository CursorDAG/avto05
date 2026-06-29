import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import type { ReactNode } from 'react';

import { TelegramInit } from './_components/TelegramInit';

export const metadata: Metadata = {
  title: 'Avto05 · Telegram Mini App',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#ffffff',
  colorScheme: 'light',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

const hideChromeCss = `
html[data-tg="1"] {
  background: var(--tg-bg, #ffffff);
  color: var(--tg-text, #0f172a);
}
html[data-tg="1"] body { background: var(--tg-bg, #ffffff); }
html[data-tg="1"] body > div > header,
html[data-tg="1"] body > div > footer { display: none !important; }
html[data-tg="1"] body > div > main { padding: 0 !important; }
html[data-tg="1"] body [role="dialog"][aria-label*="cookie" i],
html[data-tg="1"] body [role="dialog"][aria-label*="Cookie"] { display: none !important; }
html[data-tg="1"] body { min-height: 100vh; }
`;

export default function TelegramLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Script
        src="https://telegram.org/js/telegram-web-app.js"
        strategy="beforeInteractive"
      />
      <style dangerouslySetInnerHTML={{ __html: hideChromeCss }} />
      <TelegramInit />
      <div
        className="tg-shell min-h-[100dvh]"
        style={{
          background: 'var(--tg-bg, #ffffff)',
          color: 'var(--tg-text, #0f172a)',
        }}
      >
        {children}
      </div>
    </>
  );
}
