import type { Metadata } from 'next';

import { TariffsView } from '@/components/billing/TariffsView';

export const metadata: Metadata = {
  title: 'Тарифы и продвижение',
  description: 'Поднятие в выдаче, закреп в топе категории, премиум-бейдж и дилерские пакеты Avto05.ru.',
  alternates: { canonical: '/billing' },
};

export default function BillingPage() {
  return <TariffsView />;
}
