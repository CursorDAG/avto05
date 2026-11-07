'use client';

import { useEffect, useMemo, useState } from 'react';

export interface TelegramThemeParams {
  bg_color?: string;
  text_color?: string;
  hint_color?: string;
  link_color?: string;
  button_color?: string;
  button_text_color?: string;
  secondary_bg_color?: string;
  header_bg_color?: string;
  accent_text_color?: string;
  section_bg_color?: string;
  section_header_text_color?: string;
  subtitle_text_color?: string;
  destructive_text_color?: string;
}

export interface TelegramWebAppUser {
  id: number;
  is_bot?: boolean;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
  photo_url?: string;
}

export interface TelegramWebAppInitDataUnsafe {
  query_id?: string;
  user?: TelegramWebAppUser;
  receiver?: TelegramWebAppUser;
  chat_type?: string;
  chat_instance?: string;
  start_param?: string;
  auth_date?: number;
  hash?: string;
}

export interface TelegramMainButton {
  text: string;
  isVisible: boolean;
  isActive: boolean;
  isProgressVisible: boolean;
  setText(text: string): TelegramMainButton;
  onClick(cb: () => void): TelegramMainButton;
  offClick(cb: () => void): TelegramMainButton;
  show(): TelegramMainButton;
  hide(): TelegramMainButton;
  enable(): TelegramMainButton;
  disable(): TelegramMainButton;
  showProgress(leaveActive?: boolean): TelegramMainButton;
  hideProgress(): TelegramMainButton;
}

export interface TelegramBackButton {
  isVisible: boolean;
  onClick(cb: () => void): TelegramBackButton;
  offClick(cb: () => void): TelegramBackButton;
  show(): TelegramBackButton;
  hide(): TelegramBackButton;
}

export interface TelegramHapticFeedback {
  impactOccurred(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void;
  notificationOccurred(type: 'error' | 'success' | 'warning'): void;
  selectionChanged(): void;
}

export interface TelegramWebApp {
  initData: string;
  initDataUnsafe: TelegramWebAppInitDataUnsafe;
  version: string;
  platform: string;
  colorScheme: 'light' | 'dark';
  themeParams: TelegramThemeParams;
  isExpanded: boolean;
  viewportHeight: number;
  viewportStableHeight: number;
  MainButton: TelegramMainButton;
  BackButton: TelegramBackButton;
  HapticFeedback: TelegramHapticFeedback;
  ready(): void;
  expand(): void;
  close(): void;
  openLink(url: string, options?: { try_instant_view?: boolean }): void;
  openTelegramLink(url: string): void;
  onEvent(event: string, handler: () => void): void;
  offEvent(event: string, handler: () => void): void;
  setHeaderColor?(color: string): void;
  setBackgroundColor?(color: string): void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export function getTelegramWebApp(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

export function initWebApp(): TelegramWebApp | null {
  const app = getTelegramWebApp();
  if (!app) return null;
  try {
    app.ready();
    app.expand();
  } catch {
    // SDK может выкинуть при повторной инициализации в dev-перезагрузке
  }
  return app;
}

export function getInitData(): string | null {
  const app = getTelegramWebApp();
  if (!app) return null;
  return app.initData || null;
}

export function getInitDataUnsafe(): TelegramWebAppInitDataUnsafe | null {
  const app = getTelegramWebApp();
  if (!app) return null;
  return app.initDataUnsafe ?? null;
}

export interface ResolvedTelegramTheme {
  bg: string;
  text: string;
  hint: string;
  link: string;
  button: string;
  buttonText: string;
  secondaryBg: string;
  colorScheme: 'light' | 'dark';
}

const DEFAULT_LIGHT: ResolvedTelegramTheme = {
  bg: '#ffffff',
  text: '#0f172a',
  hint: '#64748b',
  link: '#0284c7',
  button: '#0E6E9F',
  buttonText: '#ffffff',
  secondaryBg: '#f1f5f9',
  colorScheme: 'light',
};

function resolve(app: TelegramWebApp | null): ResolvedTelegramTheme {
  if (!app) return DEFAULT_LIGHT;
  const p = app.themeParams ?? {};
  return {
    bg: p.bg_color ?? DEFAULT_LIGHT.bg,
    text: p.text_color ?? DEFAULT_LIGHT.text,
    hint: p.hint_color ?? DEFAULT_LIGHT.hint,
    link: p.link_color ?? DEFAULT_LIGHT.link,
    button: p.button_color ?? DEFAULT_LIGHT.button,
    buttonText: p.button_text_color ?? DEFAULT_LIGHT.buttonText,
    secondaryBg: p.secondary_bg_color ?? DEFAULT_LIGHT.secondaryBg,
    colorScheme: app.colorScheme ?? 'light',
  };
}

export function useTelegramTheme(): ResolvedTelegramTheme {
  const [app, setApp] = useState<TelegramWebApp | null>(null);
  const [revision, bump] = useState(0);

  useEffect(() => {
    const instance = getTelegramWebApp();
    setApp(instance);
    if (!instance) return;
    const handler = () => bump((n) => n + 1);
    instance.onEvent('themeChanged', handler);
    return () => {
      instance.offEvent('themeChanged', handler);
    };
  }, []);

  return useMemo(() => resolve(app), [app, revision]);
}

export function useTelegramMainButton(options: {
  text: string;
  onClick: () => void;
  show?: boolean;
}): void {
  const { text, onClick, show = true } = options;
  useEffect(() => {
    const app = getTelegramWebApp();
    if (!app) return;
    const button = app.MainButton;
    button.setText(text);
    button.onClick(onClick);
    if (show) button.show();
    else button.hide();
    return () => {
      button.offClick(onClick);
      button.hide();
    };
  }, [text, onClick, show]);
}

export function useTelegramBackButton(onClick: () => void): void {
  useEffect(() => {
    const app = getTelegramWebApp();
    if (!app) return;
    const button = app.BackButton;
    button.onClick(onClick);
    button.show();
    return () => {
      button.offClick(onClick);
      button.hide();
    };
  }, [onClick]);
}

export function applyThemeToCssVars(app: TelegramWebApp | null): void {
  if (typeof document === 'undefined') return;
  const theme = resolve(app);
  const root = document.documentElement;
  root.style.setProperty('--tg-bg', theme.bg);
  root.style.setProperty('--tg-text', theme.text);
  root.style.setProperty('--tg-hint', theme.hint);
  root.style.setProperty('--tg-link', theme.link);
  root.style.setProperty('--tg-button', theme.button);
  root.style.setProperty('--tg-button-text', theme.buttonText);
  root.style.setProperty('--tg-secondary-bg', theme.secondaryBg);
  root.dataset.tgScheme = theme.colorScheme;
}
