import { afterEach, describe, expect, it, vi } from 'vitest';

import { clearAccessToken, conversationsApi, getAccessTokenForSocket } from '../conversations';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('conversations API — refresh access-токена', () => {
  afterEach(() => {
    clearAccessToken();
    vi.unstubAllGlobals();
  });

  it('параллельные запросы чата делают один POST /auth/refresh', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        return Promise.resolve(
          jsonResponse({ accessToken: 'access-1', refreshToken: 'rt', expiresIn: 900 }),
        );
      }
      return Promise.resolve(jsonResponse({ items: [], nextCursor: null }));
    });
    vi.stubGlobal('fetch', fetchMock);

    await Promise.all([
      conversationsApi.list(),
      conversationsApi.list(),
      getAccessTokenForSocket(),
    ]);

    const refreshCalls = fetchMock.mock.calls.filter(([input]) =>
      String(input).endsWith('/auth/refresh'),
    );
    expect(refreshCalls).toHaveLength(1);
  });

  it('после неудачного refresh следующий вызов пробует снова', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ title: 'Unauthorized', status: 401 }, 401))
      .mockResolvedValueOnce(
        jsonResponse({ accessToken: 'access-2', refreshToken: 'rt', expiresIn: 900 }),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(getAccessTokenForSocket()).rejects.toMatchObject({ status: 401 });
    await expect(getAccessTokenForSocket()).resolves.toBe('access-2');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
