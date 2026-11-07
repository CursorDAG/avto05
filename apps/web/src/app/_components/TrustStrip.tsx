import { Handshake, ShieldCheck, Users } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

/**
 * Три коротких маркера доверия под поиском. Без цифр и обещаний: то, что можно
 * проверить на сайте (модерация) или увидеть в объявлении (прямой продавец).
 */
export async function TrustStrip() {
  const t = await getTranslations('home.trust');
  const items = [
    { Icon: Users, label: t('sellers') },
    { Icon: ShieldCheck, label: t('moderation') },
    { Icon: Handshake, label: t('noMiddlemen') },
  ];

  return (
    <div className="container-content hidden flex-wrap items-center gap-x-5 gap-y-1 py-3 text-xs text-neutral-600 sm:flex">
      {items.map(({ Icon, label }) => (
        <span key={label} className="inline-flex items-center gap-1.5">
          <Icon className="h-3 w-3 shrink-0 text-theme-green-600" aria-hidden />
          {label}
        </span>
      ))}
    </div>
  );
}
