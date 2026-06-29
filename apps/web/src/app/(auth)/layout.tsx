import { Logo } from '@avto05/ui';
import Link from 'next/link';
import type { ReactNode } from 'react';


export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="container-content flex min-h-[80dvh] items-center justify-center py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Link href="/" aria-label="На главную">
            <Logo />
          </Link>
        </div>
        {children}
      </div>
    </div>
  );
}
