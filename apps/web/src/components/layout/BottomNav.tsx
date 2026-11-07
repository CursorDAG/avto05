'use client';

import { cn } from '@avto05/ui';
import { Heart, Home, MessageCircle, Search, User } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

/**
 * Нижняя навигация мобильного приложения-сайта. Показывается только до lg.
 * Активная вкладка определяется по префиксу пути (/messages/[id] подсвечивает
 * «Сообщения»), «Главная» — строго по корню, иначе она активна везде.
 */
export function BottomNav() {
  const t = useTranslations('mobileNav');
  const pathname = usePathname();

  const tabs = [
    { href: '/', label: t('home'), Icon: Home },
    { href: '/search', label: t('search'), Icon: Search },
    { href: '/favorites', label: t('favorites'), Icon: Heart },
    { href: '/messages', label: t('messages'), Icon: MessageCircle },
    { href: '/me', label: t('profile'), Icon: User },
  ] as const;

  function isActive(href: string): boolean {
    // usePathname() типизирован как string | null (null — вне роутера).
    if (!pathname) return false;
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  // На странице объявления снизу своя панель с ценой и кнопкой связи
  // (MobilePriceBar, fixed bottom-0) — навигация заняла бы то же место.
  if (pathname?.startsWith('/listing')) return null;

  return (
    <nav
      aria-label={t('aria')}
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 lg:hidden',
        'border-t border-neutral-200/80 bg-white/95 backdrop-blur',
        'pb-[env(safe-area-inset-bottom)]',
      )}
    >
      <ul className="mx-auto flex h-16 max-w-md items-stretch">
        {tabs.map(({ href, label, Icon }) => {
          const active = isActive(href);
          return (
            <li key={href} className="flex-1">
              <Link
                prefetch={false}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-full flex-col items-center justify-center gap-0.5 transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-red-500',
                  active ? 'text-brand-red-600' : 'text-neutral-500 active:text-neutral-700',
                )}
              >
                <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.2 : 1.8} aria-hidden />
                <span
                  className={cn('text-xs leading-none', active ? 'font-semibold' : 'font-medium')}
                >
                  {label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
