import type { Metadata } from 'next';

import { TelegramSearchView } from '../_components/TelegramSearchView';

export const metadata: Metadata = {
  title: 'Поиск · Avto05 Mini App',
  robots: { index: false, follow: false },
};

export default function TelegramSearchPage() {
  return <TelegramSearchView />;
}
