import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { isWebPushSupported, urlBase64ToUint8Array } from '../push';

describe('urlBase64ToUint8Array', () => {
  it('decodes standard base64 payload', () => {
    const result = urlBase64ToUint8Array('aGVsbG8=');
    expect(Array.from(result)).toEqual([104, 101, 108, 108, 111]);
  });

  it('decodes urlsafe base64 (no padding, - and _ chars)', () => {
    const standard = btoa('\u00fb\u00ff>');
    const urlsafe = standard.replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
    const result = urlBase64ToUint8Array(urlsafe);
    expect(Array.from(result)).toEqual([0xfb, 0xff, 0x3e]);
  });

  it('returns empty array for empty string', () => {
    expect(urlBase64ToUint8Array('').length).toBe(0);
  });

  it('decodes typical VAPID public key length without throwing', () => {
    const vapidLike =
      'BFx5Q3wA0fHGc6mUJpFqM8KwT0Q7L9D3aPq9pH3aJk6Z8m9R4tWb1cV2dU3sY7jK5hN8oC4xM2wQ1eR3tY5uI7o';
    const bytes = urlBase64ToUint8Array(vapidLike);
    expect(bytes.byteLength).toBeGreaterThan(60);
    expect(bytes).toBeInstanceOf(Uint8Array);
  });
});

describe('isWebPushSupported', () => {
  const originalNavigator = globalThis.navigator;

  beforeEach(() => {
    vi.stubGlobal('window', globalThis.window ?? {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
    });
  });

  it('returns true when SW + PushManager + Notification are present', () => {
    Object.defineProperty(globalThis, 'navigator', {
      value: { serviceWorker: {} },
      configurable: true,
    });
    vi.stubGlobal('PushManager', function PM() {});
    vi.stubGlobal('Notification', function N() {});
    expect(isWebPushSupported()).toBe(true);
  });

  it('returns false when PushManager missing', () => {
    Object.defineProperty(globalThis, 'navigator', {
      value: { serviceWorker: {} },
      configurable: true,
    });
    vi.stubGlobal('PushManager', undefined);
    expect(isWebPushSupported()).toBe(false);
  });
});
