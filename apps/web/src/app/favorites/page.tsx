import type { Metadata } from 'next';

import { FavoritesView } from '@/components/favorites/FavoritesView';

export const metadata: Metadata = {
  title: 'Избранное',
  alternates: { canonical: '/favorites' },
  robots: { index: false, follow: false },
};

export default function FavoritesPage() {
  return <FavoritesView />;
}
