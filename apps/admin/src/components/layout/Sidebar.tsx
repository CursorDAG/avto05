'use client';

import { cn, Logo } from '@avto05/ui';
import {
  ClipboardList,
  CreditCard,
  Flag,
  FolderTree,
  Gift,
  Layers,
  LayoutDashboard,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Sliders,
  Star,
  Store,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ComponentType } from 'react';

export type AdminRole = 'MODERATOR' | 'ADMIN' | 'SUPERADMIN';

interface NavItem {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  // Самые узкие роли, которые могут видеть пункт.
  roles?: ReadonlyArray<AdminRole>;
  // Счётчик-бейдж: очередь модерации.
  counter?: 'pending';
}

// Только реально существующие разделы: битые ссылки в навигации модератора
// выглядят как «кабинет не работает». Новые пункты — вместе со страницей.
const NAV: ReadonlyArray<NavItem> = [
  { href: '/', label: 'Дашборд', icon: LayoutDashboard },
  { href: '/moderation', label: 'Проверка объявлений', icon: ClipboardList, counter: 'pending' },
  { href: '/listings', label: 'Объявления', icon: Layers },
  // Каталог — ручное наполнение справочника: править может только ADMIN/SUPERADMIN,
  // поэтому модератору пункт не показываем (API на запись тоже закрыт).
  { href: '/catalog', label: 'Каталог', icon: FolderTree, roles: ['ADMIN', 'SUPERADMIN'] },
  { href: '/reviews', label: 'Отзывы', icon: Star },
  // Модератору нужен бан спамеров — API /admin/users открыт для MODERATOR.
  { href: '/users', label: 'Пользователи', icon: Users },
  { href: '/dealers', label: 'Дилеры', icon: Store, roles: ['ADMIN', 'SUPERADMIN'] },
  { href: '/tariffs', label: 'Тарифы', icon: CreditCard, roles: ['ADMIN', 'SUPERADMIN'] },
  { href: '/credits', label: 'Бонусы', icon: Gift, roles: ['ADMIN', 'SUPERADMIN'] },
  { href: '/reports', label: 'Жалобы', icon: Flag },
  { href: '/blacklist', label: 'Блэклист', icon: ShieldOff },
  { href: '/fraud', label: 'Жалобы антифрода', icon: ShieldAlert },
  { href: '/config', label: 'Конфигурация', icon: Sliders, roles: ['ADMIN', 'SUPERADMIN'] },
  { href: '/security', label: 'Безопасность', icon: ShieldCheck },
];

function visibleNav(role: AdminRole): ReadonlyArray<NavItem> {
  return NAV.filter((item) => !item.roles || item.roles.includes(role));
}

function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

interface NavListProps {
  userRole: AdminRole;
  pendingCount: number;
}

function NavList({ userRole, pendingCount }: NavListProps) {
  const pathname = usePathname();

  return (
    <ul className="flex flex-col gap-1">
      {visibleNav(userRole).map((item) => {
        const Icon = item.icon;
        const active = isActive(pathname, item.href);
        const count = item.counter === 'pending' ? pendingCount : 0;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex h-10 items-center gap-2 rounded-sm px-3 text-sm transition-colors duration-micro',
                active ? 'bg-brand-red-500 text-white' : 'text-neutral-700 hover:bg-neutral-100',
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {count > 0 ? (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums',
                    active ? 'bg-white text-brand-red-600' : 'bg-brand-red-500 text-white',
                  )}
                >
                  {count > 99 ? '99+' : count}
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

interface SidebarProps extends NavListProps {
  userEmail: string;
}

export function Sidebar({ userEmail, userRole, pendingCount }: SidebarProps) {
  return (
    <aside className="hidden border-r border-neutral-200 bg-white md:flex md:flex-col">
      <div className="flex h-16 items-center border-b border-neutral-200 px-4">
        <Link href="/" className="flex items-center gap-2">
          <Logo width={120} />
          <span className="rounded-sm bg-brand-red-500 px-1.5 py-0.5 text-xs font-semibold text-white">
            admin
          </span>
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto p-2" aria-label="Разделы админки">
        <NavList userRole={userRole} pendingCount={pendingCount} />
      </nav>

      <div className="border-t border-neutral-200 p-3">
        <div className="mb-2 truncate text-xs text-neutral-500">{userEmail}</div>
        <div className="mb-2 text-xs font-semibold text-neutral-700">{userRole}</div>
        <form action="/api/auth/logout" method="post">
          <button
            type="submit"
            className="flex h-9 w-full items-center justify-center gap-2 rounded-sm border border-neutral-200 text-sm text-neutral-700 transition-colors hover:bg-neutral-100"
          >
            <LogOut className="h-4 w-4" />
            Выйти
          </button>
        </form>
      </div>
    </aside>
  );
}

// До этой навигации на экранах < md у админки не было меню вообще:
// сайдбар скрыт, а бургер не предусмотрен.
export function MobileNav({ userRole, pendingCount }: NavListProps) {
  const pathname = usePathname();

  return (
    <nav
      className="-mx-6 mb-4 flex gap-2 overflow-x-auto border-b border-neutral-200 px-6 pb-2 md:hidden"
      aria-label="Разделы админки"
    >
      {visibleNav(userRole).map((item) => {
        const Icon = item.icon;
        const active = isActive(pathname, item.href);
        const count = item.counter === 'pending' ? pendingCount : 0;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex h-9 shrink-0 items-center gap-2 rounded-sm border px-3 text-sm',
              active
                ? 'border-brand-red-500 bg-brand-red-500 text-white'
                : 'border-neutral-200 bg-white text-neutral-700',
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
            {count > 0 ? (
              <span
                className={cn(
                  'rounded-full px-1.5 text-xs font-semibold tabular-nums',
                  active ? 'bg-white text-brand-red-600' : 'bg-brand-red-500 text-white',
                )}
              >
                {count > 99 ? '99+' : count}
              </span>
            ) : null}
          </Link>
        );
      })}
      <form action="/api/auth/logout" method="post" className="ml-auto">
        <button
          type="submit"
          className="flex h-9 shrink-0 items-center gap-1 rounded-sm border border-neutral-200 bg-white px-3 text-sm text-neutral-700"
        >
          <LogOut className="h-4 w-4" />
          Выйти
        </button>
      </form>
    </nav>
  );
}
