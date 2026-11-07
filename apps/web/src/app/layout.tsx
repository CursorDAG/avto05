import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';

import { CookieBanner } from './_components/CookieBanner';

import { BottomNav } from '@/components/layout/BottomNav';
import { Footer } from '@/components/layout/Footer';
import { Header } from '@/components/layout/Header';
import { InstallPrompt } from '@/components/pwa/InstallPrompt';
import { ServiceWorkerRegister } from '@/components/pwa/ServiceWorkerRegister';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AnalyticsProvider } from '@/lib/analytics/AnalyticsProvider';
import { publicEnv } from '@/lib/env';

import '@/styles/globals.css';

const inter = Inter({
  subsets: ['latin', 'cyrillic'],
  display: 'swap',
  variable: '--font-sans',
});

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_SITE_URL),
  title: {
    default: 'Avto05.ru — авто Дагестана и СКФО',
    template: '%s · Avto05.ru',
  },
  description:
    'Региональная доска объявлений авто. Махачкала, Каспийск, Хасавюрт, Дербент и весь Северный Кавказ. Без посредников.',
  applicationName: 'Avto05.ru',
  authors: [{ name: 'Avto05.ru' }],
  creator: 'Avto05.ru',
  publisher: 'Avto05.ru',
  category: 'Automotive marketplace',
  keywords: [
    'автомобили Дагестан',
    'купить авто Махачкала',
    'продать автомобиль Дагестан',
    'автозапчасти Дагестан',
    'объявления авто СКФО',
  ],
  openGraph: {
    type: 'website',
    locale: 'ru_RU',
    siteName: 'Avto05.ru',
    title: 'Avto05.ru — автомобили и запчасти в Дагестане',
    description: 'Ищите автомобили, запчасти и продавцов в Дагестане и по всему Северному Кавказу.',
    url: publicEnv.NEXT_PUBLIC_SITE_URL,
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Avto05.ru — автомобили и запчасти в Дагестане',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Avto05.ru — автомобили и запчасти в Дагестане',
    description: 'Региональные объявления автомобилей и запчастей.',
    images: ['/og-image.png'],
  },
  robots: { index: true, follow: true },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    title: 'Avto05',
    statusBarStyle: 'default',
  },
};

export const viewport: Viewport = {
  themeColor: '#034378',
  colorScheme: 'light',
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const messages = await getMessages();

  return (
    <html lang="ru" className={inter.variable}>
      <head>
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        {/*
          Превью палитры без пересборки и рантайм-откат:
          ?brand=classic → прежний красный, ?brand=logo → новая синяя палитра.
          Выбор запоминается в localStorage; скрипт в <head> выполняется до
          первой отрисовки, поэтому вспышки старой темы нет.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var b=new URLSearchParams(location.search).get('brand');if(b==='classic'||b==='logo'){localStorage.setItem('avto05-brand',b);}if(localStorage.getItem('avto05-brand')==='classic'){document.documentElement.setAttribute('data-brand','classic');}}catch(e){}})();",
          }}
        />
      </head>
      <body className="font-sans antialiased">
        <NextIntlClientProvider messages={messages} locale="ru" timeZone="Europe/Moscow">
          <ThemeProvider>
            <AnalyticsProvider>
              <div className="flex min-h-dvh flex-col">
                <Header />
                {/* pb-16 (64px) — высота нижней навигации: без него она перекрывает подвал */}
                <main className="flex-1 pb-16 lg:pb-0">{children}</main>
                <Footer />
              </div>
              <BottomNav />
              <InstallPrompt />
              <ServiceWorkerRegister />
              <CookieBanner />
            </AnalyticsProvider>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
