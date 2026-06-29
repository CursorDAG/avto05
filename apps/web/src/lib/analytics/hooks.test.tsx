import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const trackMock = vi.fn();
vi.mock('./posthog', () => ({
  track: (...args: unknown[]) => trackMock(...args),
}));

const pathnameRef = { current: '/' };
const searchRef = { current: new URLSearchParams('') };

vi.mock('next/navigation', () => ({
  usePathname: () => pathnameRef.current,
  useSearchParams: () => searchRef.current,
}));

import { useTrackListingView, usePageViewTracker } from './hooks';

function ListingProbe({ id }: { id: string }) {
  useTrackListingView(id, { categoryId: 'c1' });
  return null;
}

function PageViewProbe() {
  usePageViewTracker();
  return null;
}

beforeEach(() => {
  trackMock.mockReset();
  pathnameRef.current = '/';
  searchRef.current = new URLSearchParams('');
});

describe('useTrackListingView', () => {
  it('капчит listing_viewed при монтировании', () => {
    render(<ListingProbe id="l1" />);
    expect(trackMock).toHaveBeenCalledWith('listing_viewed', { listingId: 'l1', categoryId: 'c1' });
  });

  it('не капчит повторно при ре-рендере с тем же listingId', () => {
    const { rerender } = render(<ListingProbe id="l1" />);
    rerender(<ListingProbe id="l1" />);
    expect(trackMock).toHaveBeenCalledTimes(1);
  });
});

describe('usePageViewTracker', () => {
  it('капчит $pageview при монтировании', () => {
    render(<PageViewProbe />);
    expect(trackMock).toHaveBeenCalledWith(
      '$pageview',
      expect.objectContaining({ pathname: '/', url: '/' }),
    );
  });
});
