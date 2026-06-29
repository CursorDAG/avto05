import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import type { ReactNode } from 'react';

import '@/styles/globals.css';

const inter = Inter({
  subsets: ['latin', 'cyrillic'],
  display: 'swap',
  variable: '--font-sans',
});

export const metadata: Metadata = {
  title: { default: 'Avto05 · Admin', template: '%s · Avto05 Admin' },
  robots: { index: false, follow: false },
  applicationName: 'Avto05 Admin',
};

export const viewport: Viewport = {
  themeColor: '#E11D2B',
  colorScheme: 'light',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" className={inter.variable}>
      <body className="font-sans antialiased text-neutral-900">{children}</body>
    </html>
  );
}
