import { renderHook, act } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  applyThemeToCssVars,
  getInitData,
  getInitDataUnsafe,
  getTelegramWebApp,
  initWebApp,
  useTelegramTheme,
  type TelegramWebApp,
} from '@/lib/telegram';

type Events = Record<string, Array<() => void>>;

function makeFakeWebApp(overrides: Partial<TelegramWebApp> = {}): {
  app: TelegramWebApp;
  trigger: (event: string) => void;
  events: Events;
} {
  const events: Events = {};
  const app: TelegramWebApp = {
    initData: 'auth_date=1&hash=x',
    initDataUnsafe: { user: { id: 42, first_name: 'Rustam' } },
    version: '7.0',
    platform: 'android',
    colorScheme: 'light',
    themeParams: {
      bg_color: '#ffffff',
      text_color: '#111111',
      hint_color: '#888888',
      link_color: '#0a84ff',
      button_color: '#0E6E9F',
      button_text_color: '#ffffff',
      secondary_bg_color: '#f3f3f3',
    },
    isExpanded: false,
    viewportHeight: 600,
    viewportStableHeight: 600,
    MainButton: {
      text: '',
      isVisible: false,
      isActive: true,
      isProgressVisible: false,
      setText: vi.fn().mockReturnThis() as unknown as TelegramWebApp['MainButton']['setText'],
      onClick: vi.fn().mockReturnThis() as unknown as TelegramWebApp['MainButton']['onClick'],
      offClick: vi.fn().mockReturnThis() as unknown as TelegramWebApp['MainButton']['offClick'],
      show: vi.fn().mockReturnThis() as unknown as TelegramWebApp['MainButton']['show'],
      hide: vi.fn().mockReturnThis() as unknown as TelegramWebApp['MainButton']['hide'],
      enable: vi.fn().mockReturnThis() as unknown as TelegramWebApp['MainButton']['enable'],
      disable: vi.fn().mockReturnThis() as unknown as TelegramWebApp['MainButton']['disable'],
      showProgress: vi
        .fn()
        .mockReturnThis() as unknown as TelegramWebApp['MainButton']['showProgress'],
      hideProgress: vi
        .fn()
        .mockReturnThis() as unknown as TelegramWebApp['MainButton']['hideProgress'],
    },
    BackButton: {
      isVisible: false,
      onClick: vi.fn().mockReturnThis() as unknown as TelegramWebApp['BackButton']['onClick'],
      offClick: vi.fn().mockReturnThis() as unknown as TelegramWebApp['BackButton']['offClick'],
      show: vi.fn().mockReturnThis() as unknown as TelegramWebApp['BackButton']['show'],
      hide: vi.fn().mockReturnThis() as unknown as TelegramWebApp['BackButton']['hide'],
    },
    HapticFeedback: {
      impactOccurred: vi.fn(),
      notificationOccurred: vi.fn(),
      selectionChanged: vi.fn(),
    },
    ready: vi.fn(),
    expand: vi.fn(),
    close: vi.fn(),
    openLink: vi.fn(),
    openTelegramLink: vi.fn(),
    onEvent: vi.fn((event: string, handler: () => void) => {
      events[event] = events[event] ?? [];
      events[event].push(handler);
    }) as unknown as TelegramWebApp['onEvent'],
    offEvent: vi.fn((event: string, handler: () => void) => {
      events[event] = (events[event] ?? []).filter((h) => h !== handler);
    }) as unknown as TelegramWebApp['offEvent'],
    ...overrides,
  };
  return {
    app,
    events,
    trigger: (event: string) => {
      (events[event] ?? []).forEach((h) => h());
    },
  };
}

afterEach(() => {
  delete (window as { Telegram?: unknown }).Telegram;
  delete document.documentElement.dataset.tgScheme;
  document.documentElement.style.cssText = '';
  vi.restoreAllMocks();
});

describe('telegram helpers', () => {
  it('getTelegramWebApp returns null when SDK is absent', () => {
    expect(getTelegramWebApp()).toBeNull();
    expect(getInitData()).toBeNull();
    expect(getInitDataUnsafe()).toBeNull();
  });

  it('getTelegramWebApp returns instance when present', () => {
    const { app } = makeFakeWebApp();
    (window as { Telegram?: unknown }).Telegram = { WebApp: app };
    expect(getTelegramWebApp()).toBe(app);
    expect(getInitData()).toBe('auth_date=1&hash=x');
    expect(getInitDataUnsafe()?.user?.id).toBe(42);
  });

  it('initWebApp calls ready and expand', () => {
    const { app } = makeFakeWebApp();
    (window as { Telegram?: unknown }).Telegram = { WebApp: app };
    const ready = app.ready as unknown as ReturnType<typeof vi.fn>;
    const expand = app.expand as unknown as ReturnType<typeof vi.fn>;
    initWebApp();
    expect(ready).toHaveBeenCalledOnce();
    expect(expand).toHaveBeenCalledOnce();
  });

  it('applyThemeToCssVars writes CSS variables on :root', () => {
    const { app } = makeFakeWebApp();
    (window as { Telegram?: unknown }).Telegram = { WebApp: app };
    applyThemeToCssVars(app);
    expect(document.documentElement.style.getPropertyValue('--tg-bg')).toBe('#ffffff');
    expect(document.documentElement.style.getPropertyValue('--tg-button')).toBe('#0E6E9F');
    expect(document.documentElement.dataset.tgScheme).toBe('light');
  });

  it('useTelegramTheme subscribes to themeChanged and returns fresh values', () => {
    const { app, trigger } = makeFakeWebApp();
    (window as { Telegram?: unknown }).Telegram = { WebApp: app };
    const { result, unmount } = renderHook(() => useTelegramTheme());
    expect(result.current.bg).toBe('#ffffff');

    app.themeParams = { ...app.themeParams, bg_color: '#000000', text_color: '#eeeeee' };
    (app as { colorScheme: 'light' | 'dark' }).colorScheme = 'dark';
    act(() => {
      trigger('themeChanged');
    });
    expect(result.current.bg).toBe('#000000');
    expect(result.current.colorScheme).toBe('dark');

    const offEvent = app.offEvent as unknown as ReturnType<typeof vi.fn>;
    unmount();
    expect(offEvent).toHaveBeenCalledWith('themeChanged', expect.any(Function));
  });
});
