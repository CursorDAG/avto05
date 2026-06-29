import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PriceChart } from '../PriceChart';

const { apiFetchMock } = vi.hoisted(() => ({ apiFetchMock: vi.fn() }));

vi.mock('@/lib/api/client', () => {
  class ApiError extends Error {
    constructor(public readonly problem: { title: string; status: number }) {
      super(problem.title);
      this.name = 'ApiError';
    }
  }
  return {
    apiFetch: apiFetchMock,
    ApiError,
  };
});

beforeEach(() => {
  apiFetchMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('PriceChart', () => {
  it('показывает empty-fallback при 0 точек', async () => {
    apiFetchMock.mockResolvedValue({ items: [] });
    render(<PriceChart listingId="abc" />);

    await waitFor(() => {
      expect(screen.getByText('empty')).toBeInTheDocument();
    });
    expect(document.querySelector('svg')).toBeNull();
  });

  it('показывает empty-fallback при 1 точке (<2)', async () => {
    apiFetchMock.mockResolvedValue({
      items: [
        { price: '1000000', currency: 'RUB', changedAt: '2026-04-01T00:00:00Z' },
      ],
    });
    render(<PriceChart listingId="abc" />);

    await waitFor(() => {
      expect(screen.getByText('empty')).toBeInTheDocument();
    });
    expect(document.querySelector('svg')).toBeNull();
  });

  it('рендерит SVG и путь линии при >=2 точках, max/min подписи отформатированы через Intl', async () => {
    apiFetchMock.mockResolvedValue({
      items: [
        { price: '900000', currency: 'RUB', changedAt: '2026-02-01T00:00:00Z' },
        { price: '1000000', currency: 'RUB', changedAt: '2026-01-01T00:00:00Z' },
        { price: '850000', currency: 'RUB', changedAt: '2026-03-01T00:00:00Z' },
      ],
    });
    render(<PriceChart listingId="abc" />);

    const svg = await waitFor(() => {
      const found = document.querySelector('svg');
      expect(found).not.toBeNull();
      return found!;
    });

    const paths = svg.querySelectorAll('path');
    expect(paths).toHaveLength(1);
    const d = paths[0]!.getAttribute('d')!;
    expect(d.startsWith('M ')).toBe(true);
    expect((d.match(/L /g) ?? []).length).toBe(2);

    const circles = svg.querySelectorAll('circle');
    expect(circles).toHaveLength(3);

    const texts = Array.from(svg.querySelectorAll('text')).map((t) => t.textContent);
    const joined = texts.join(' | ');
    expect(joined).toMatch(/1\s?000\s?000/);
    expect(joined).toMatch(/850\s?000/);
    expect(joined).toMatch(/₽/);
  });

  it('запрашивает правильный endpoint и URL-encode id', async () => {
    apiFetchMock.mockResolvedValue({ items: [] });
    render(<PriceChart listingId="abc/bad" />);

    await waitFor(() => {
      expect(apiFetchMock).toHaveBeenCalled();
    });
    const [path] = apiFetchMock.mock.calls[0]!;
    expect(path).toBe('/listings/abc%2Fbad/price-history');
  });

  it('показывает сообщение об ошибке при отказе API', async () => {
    apiFetchMock.mockRejectedValue(new Error('boom'));
    render(<PriceChart listingId="abc" />);

    await waitFor(() => {
      expect(screen.getByText('loadError')).toBeInTheDocument();
    });
  });
});
