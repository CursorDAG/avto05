import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CookieBanner } from '@/app/_components/CookieBanner';

const setAnalyticsConsentMock = vi.fn();

vi.mock('@/lib/analytics/posthog', () => ({
  setAnalyticsConsent: (granted: boolean) => setAnalyticsConsentMock(granted),
}));

const CONSENT_KEY = 'avto05.cookieConsent';

beforeEach(() => {
  window.localStorage.clear();
  setAnalyticsConsentMock.mockReset();
});

afterEach(() => {
  window.localStorage.clear();
});

describe('CookieBanner', () => {
  it('рендерится, если согласие ещё не установлено', () => {
    render(<CookieBanner />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'accept' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'essentialOnly' })).toBeInTheDocument();
  });

  it('скрыт, если localStorage уже содержит "all"', () => {
    window.localStorage.setItem(CONSENT_KEY, 'all');
    render(<CookieBanner />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('скрыт, если localStorage уже содержит "essential"', () => {
    window.localStorage.setItem(CONSENT_KEY, 'essential');
    render(<CookieBanner />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('клик «Принять» сохраняет "all" и opt-in аналитики, скрывает баннер', async () => {
    const user = userEvent.setup();
    render(<CookieBanner />);
    await user.click(screen.getByRole('button', { name: 'accept' }));
    expect(window.localStorage.getItem(CONSENT_KEY)).toBe('all');
    expect(setAnalyticsConsentMock).toHaveBeenCalledWith(true);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('клик «Только необходимые» сохраняет "essential" и opt-out аналитики', async () => {
    const user = userEvent.setup();
    render(<CookieBanner />);
    await user.click(screen.getByRole('button', { name: 'essentialOnly' }));
    expect(window.localStorage.getItem(CONSENT_KEY)).toBe('essential');
    expect(setAnalyticsConsentMock).toHaveBeenCalledWith(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
