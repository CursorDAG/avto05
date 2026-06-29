import type { Metadata } from 'next';

import { VerifyPhoneFlow } from '@/components/auth/VerifyPhoneFlow';

export const metadata: Metadata = {
  title: 'Подтверждение телефона',
  alternates: { canonical: '/verify-phone' },
  robots: { index: false, follow: false },
};

export default function VerifyPhonePage() {
  return <VerifyPhoneFlow />;
}
