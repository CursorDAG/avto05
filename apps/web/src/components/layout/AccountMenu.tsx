'use client';

import type { UserDto } from '@avto05/types';
import { Button } from '@avto05/ui';
import { Heart, LogIn, LogOut, ShieldCheck, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';

import { AUTH_CHANGED_EVENT, authApi, meApi } from '@/lib/api/auth';
import { getAccessToken } from '@/lib/api/token-store';
import { hasSessionMarker } from '@/lib/auth/session-marker';
import { publicEnv } from '@/lib/env';

const STAFF_ROLES: ReadonlyArray<string> = ['MODERATOR', 'ADMIN', 'SUPERADMIN'];
const ADMIN_URL = publicEnv.NEXT_PUBLIC_ADMIN_URL.replace(/\/$/, '');

// Вход в шапке: до логина — «Войти», после — меню пользователя со ссылкой
// в кабинет и (для модераторов/админов) в админку. Раньше шапка всегда
// показывала «Войти», даже когда сессия уже была.
export function AccountMenu() {
  const t = useTranslations('header');
  const router = useRouter();
  const [user, setUser] = useState<UserDto | null>(null);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  const load = useCallback(() => {
    // Маркер cookie-сессии: accessToken мог не пережить перезагрузку вкладки,
    // но сессию можно восстановить по refresh-cookie.
    if (!getAccessToken() && !hasSessionMarker()) {
      setUser(null);
      return;
    }
    meApi
      .get()
      .then(setUser)
      .catch(() => setUser(null));
  }, []);

  useEffect(() => {
    load();
    window.addEventListener(AUTH_CHANGED_EVENT, load);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, load);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  async function handleLogout(): Promise<void> {
    try {
      await authApi.logout();
    } catch {
      /* токен всё равно сбрасываем локально */
    }
    setUser(null);
    setOpen(false);
    router.push('/');
    router.refresh();
  }

  if (!user) {
    return (
      <>
        <Link
          prefetch={false}
          href="/login"
          aria-label={t('actions.login')}
          className="inline-flex h-10 w-10 items-center justify-center rounded-md text-neutral-700 hover:bg-neutral-100 active:bg-neutral-200 sm:hidden"
        >
          <LogIn className="h-5 w-5" />
        </Link>
        <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
          <Link prefetch={false} href="/login">
            {t('actions.login')}
          </Link>
        </Button>
      </>
    );
  }

  const isStaff = STAFF_ROLES.includes(user.role);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex h-10 items-center gap-2 rounded-md px-2 text-sm text-neutral-700 hover:bg-neutral-100"
      >
        <UserRound className="h-5 w-5" aria-hidden />
        <span className="hidden truncate sm:inline">{user.name}</span>
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-72 rounded-md border border-neutral-200 bg-white p-1 shadow-md"
        >
          <div className="truncate px-3 py-2 text-xs text-neutral-500">{user.email}</div>
          <Link
            href="/me"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="block rounded-sm px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-100"
          >
            {t('profile')}
          </Link>
          <Link
            href="/favorites"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 rounded-sm px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-100"
          >
            <Heart className="h-4 w-4" aria-hidden />
            {t('favorites')}
          </Link>
          <Link
            href="/me/listings"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="block rounded-sm px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-100"
          >
            {t('myAds')}
          </Link>
          {isStaff ? (
            <a
              href={`${ADMIN_URL}/moderation`}
              role="menuitem"
              className="flex items-center gap-2 rounded-sm px-3 py-2 text-sm font-medium text-brand-red-600 hover:bg-neutral-100"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden />
              {t('moderation')}
            </a>
          ) : null}
          <Link
            href="/me/settings"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="block rounded-sm px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-100"
          >
            {t('settings')}
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-sm px-3 py-2 text-left text-sm text-neutral-700 hover:bg-neutral-100"
          >
            <LogOut className="h-4 w-4" aria-hidden />
            {t('logout')}
          </button>
        </div>
      ) : null}
    </div>
  );
}
