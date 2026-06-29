import { describe, expect, it, jest, beforeEach } from "@jest/globals";

process.env.EXPO_PUBLIC_API_BASE_URL = "https://test.api/v1";

jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      store.delete(key);
    }),
    __reset: () => store.clear(),
  };
});

jest.mock("expo-constants", () => ({
  default: { expoConfig: { extra: { apiBaseUrl: "https://test.api/v1" } } },
}));

import * as SecureStore from "expo-secure-store";
import { favoritesApi } from "../lib/api/favorites";

describe("favoritesApi", () => {
  const fetchMock = jest.fn() as jest.MockedFunction<typeof fetch>;
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    fetchMock.mockReset();
    (SecureStore as unknown as { __reset: () => void }).__reset();
    await SecureStore.setItemAsync("avto05.accessToken", "tok-1");
    (globalThis as { fetch: typeof fetch }).fetch = fetchMock as unknown as typeof fetch;
  });

  afterAll(() => {
    (globalThis as { fetch: typeof fetch }).fetch = originalFetch;
  });

  function mockJson(body: unknown, status = 200) {
    fetchMock.mockResolvedValueOnce({
      ok: status >= 200 && status < 300,
      status,
      headers: { get: () => "application/json" },
      json: async () => body,
      text: async () => JSON.stringify(body),
    } as unknown as Response);
  }

  it("list() GETs /me/favorites with cursor and limit", async () => {
    mockJson({ items: [], page: { nextCursor: null, limit: 20 } });

    await favoritesApi.list("c1", 20);

    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit & { headers: Record<string, string> }];
    expect(url).toBe("https://test.api/v1/me/favorites?cursor=c1&limit=20");
    expect(init.method).toBe("GET");
    expect(init.headers.Authorization).toBe("Bearer tok-1");
  });

  it("list() omits query string when no params", async () => {
    mockJson({ items: [], page: { nextCursor: null, limit: 20 } });

    await favoritesApi.list();

    const [url] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe("https://test.api/v1/me/favorites");
  });

  it("add() POSTs /me/favorites/:id and returns toggle dto", async () => {
    mockJson({ favorited: true, favoritesCount: 5 });

    const res = await favoritesApi.add("listing-1");

    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe("https://test.api/v1/me/favorites/listing-1");
    expect(init.method).toBe("POST");
    expect(res).toEqual({ favorited: true, favoritesCount: 5 });
  });

  it("remove() DELETEs /me/favorites/:id", async () => {
    mockJson({ favorited: false, favoritesCount: 4 });

    const res = await favoritesApi.remove("listing-1");

    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe("https://test.api/v1/me/favorites/listing-1");
    expect(init.method).toBe("DELETE");
    expect(res.favorited).toBe(false);
  });

  it("encodes special characters in listing id", async () => {
    mockJson({ favorited: true, favoritesCount: 1 });

    await favoritesApi.add("a b/c");

    const [url] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe("https://test.api/v1/me/favorites/a%20b%2Fc");
  });
});
