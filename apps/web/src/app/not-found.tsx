import { Button } from '@avto05/ui';
import Link from 'next/link';
import { useTranslations } from 'next-intl';


export default function NotFound() {
  const t = useTranslations('notFound');
  return (
    <div className="container-content flex min-h-[60dvh] flex-col items-center justify-center gap-4 py-16 text-center">
      <h1 className="text-4xl font-bold text-neutral-900">{t('title')}</h1>
      <p className="max-w-md text-neutral-600">{t('subtitle')}</p>
      <Button asChild variant="primary">
        <Link href="/">{t('home')}</Link>
      </Button>
    </div>
  );
}
