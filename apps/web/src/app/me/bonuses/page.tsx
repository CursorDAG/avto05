import type { Metadata } from 'next';

import { MyBonusesView } from '@/components/me/MyBonusesView';

export const metadata: Metadata = {
  title: 'Бонусы',
  robots: { index: false, follow: false },
};

export default function MyBonusesPage() {
  return <MyBonusesView />;
}
