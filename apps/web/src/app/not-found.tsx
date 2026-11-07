import { Button } from '@avto05/ui';
import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';


export default function NotFound() {
  const t = useTranslations('notFound');
  return (
    <div className="container-content flex min-h-[60dvh] flex-col items-center justify-center gap-4 py-16 text-center">
      {/* Вертикальный логотип из design/brand: для компактного блока он читается
          лучше горизонтального, а при 112px остаётся выше минимума 64px. */}
      <Image
        src="/logo-stacked.png"
        alt="Avto05.ru"
        width={140}
        height={82}
        priority
        className="h-auto w-28"
      />
      <h1 className="text-4xl font-bold text-neutral-900">{t('title')}</h1>
      <p className="max-w-md text-neutral-600">{t('subtitle')}</p>
      <Button asChild variant="primary">
        <Link href="/">{t('home')}</Link>
      </Button>
    </div>
  );
}
