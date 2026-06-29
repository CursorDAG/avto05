'use client';

import { cn, Logo } from '@avto05/ui';
import {
  BarChart3,
  ClipboardList,
  CreditCard,
  Flag,
  Layers,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldAlert,
  ShieldOff,
  Sliders,
  Star,
  Store,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ComponentType } from 'react';


interface NavItem {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  // Самые узкие роли, которые могут видеть пункт. Для скелета — все доступны.
  roles?: ReadonlyArray<'MODERATOR' | 'ADMIN' | 'SUPERADMIN'>;
}

const NAV: ReadonlyArray<NavItem> = [
  { href: '/', label: 'Дашборд', icon: LayoutDashboard },
  { href: '/moderation', label: 'Модерация', icon: ClipboardList },
  { href: '/reviews', label: 'Отзывы', icon: Star },
  { href: '/listings', label: 'Объявления', icon: Layers },
  { href: '/users', label: 'Пользователи', icon: Users, roles: ['ADMIN', 'SUPERADMIN'] },
  { href: '/dealers', label: 'Дилеры', icon: Store, roles: ['ADMIN', 'SUPERADMIN'] },
  { href: '/reports', label: 'Жалобы', icon: Flag },
  { href: '/analytics', label: 'Аналитика', icon: BarChart3, roles: ['ADMIN', 'SUPERADMIN'] },
  { href: '/tariffs', label: 'Тарифы', icon: CreditCard, roles: ['ADMIN', 'SUPERADMIN'] },
  { href: '/blacklist', label: 'Блэклист', icon: ShieldOff },
  { href: '/fraud', label: 'Жалобы антифрода', icon: ShieldAlert },
  { href: '/config', label: 'Конфигурация', icon: Sliders, roles: ['ADMIN', 'SUPERADMIN'] },
  { href: '/settings', label: 'Настройки', icon: Settings, roles: ['ADMIN', 'SUPERADMIN'] },
];

interface SidebarProps {
  userEmail: string;
  userRole: 'MODERATOR' | 'ADMIN' | 'SUPERADMIN';
}

export function Sidebar({ userEmail, userRole }: SidebarProps) {
  const pathname = usePathname();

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

      <nav className="flex-1 overflow-y-auto p-2">
        <ul className="flex flex-col gap-1">
          {NAV.filter((item) => !item.roles || item.roles.includes(userRole)).map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex h-10 items-center gap-3 rounded-sm px-3 text-sm transition-colors duration-micro',
                    active
                      ? 'bg-brand-red-500 text-white'
                      : 'text-neutral-700 hover:bg-neutral-100',
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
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
