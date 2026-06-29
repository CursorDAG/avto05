import type { Metadata } from 'next';

import { ResetForm } from '@/components/auth/ResetForm';

export const metadata: Metadata = {
  title: 'Сброс пароля',
  alternates: { canonical: '/reset' },
  robots: { index: false, follow: false },
};

interface Props {
  searchParams: Promise<{ token?: string }>;
}

export default async function ResetPage({ searchParams }: Props) {
  const { token } = await searchParams;
  return <ResetForm token={token ?? null} />;
}
