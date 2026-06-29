import type { Metadata } from 'next';
import Link from 'next/link';

import { TelegramFeed } from './_components/TelegramFeed';

export const metadata: Metadata = {
  title: 'Avto05 · Telegram Mini App',
  robots: { index: false, follow: false },
};

export default function TelegramHomePage() {
  return (
    <div className="flex flex-col gap-3 pb-8 pt-4">
      <header className="flex items-center justify-between px-4">
        <h1 className="text-lg font-semibold" style={{ color: 'var(--tg-text)' }}>
          Avto05
        </h1>
        <Link
          href="/tg/search"
          className="rounded-full px-3 py-1 text-xs font-medium"
          style={{
            background: 'var(--tg-button)',
            color: 'var(--tg-button-text)',
          }}
        >
          Поиск
        </Link>
      </header>

      <TelegramFeed />
    </div>
  );
}
