import { describe, expect, it, jest, beforeEach } from "@jest/globals";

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

import { apiFetch } from "../lib/api";

describe("apiFetch", () => {
  const fetchMock = jest.fn() as jest.MockedFunction<typeof fetch>;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    fetchMock.mockReset();
    (SecureStore as unknown as { __reset: () => void }).__reset();
    (globalThis as { fetch: typeof fetch }).fetch = fetchMock as unknown as typeof fetch;
  });

  afterAll(() => {
    (globalThis as { fetch: typeof fetch }).fetch = originalFetch;
  });

  function mockResponse(status: number, body: unknown) {
    fetchMock.mockResolvedValueOnce({
      ok: status >= 200 && status < 300,
      status,
      headers: { get: () => "application/json" },
      json: async () => body,
      text: async () => JSON.stringify(body),
    } as unknown as Response);
  }

  it("attaches Authorization header when access token is in secure store", async () => {
    await SecureStore.setItemAsync("avto05.accessToken", "tok-123");
    mockResponse(200, { ok: true });

    await apiFetch("GET", "/me");

    const [, init] = fetchMock.mock.calls[0]! as [unknown, RequestInit & { headers: Record<string, string> }];
    expect(init.headers.Authorization).toBe("Bearer tok-123");
  });

  it("does not attach Authorization when no token is stored", async () => {
    mockResponse(200, { ok: true });

    await apiFetch("GET", "/listings", undefined, { auth: false });

    const [, init] = fetchMock.mock.calls[0]! as [unknown, RequestInit & { headers: Record<string, string> }];
    expect(init.headers.Authorization).toBeUndefined();
  });

  it("clears tokens on 401 response", async () => {
    await SecureStore.setItemAsync("avto05.accessToken", "tok");
    await SecureStore.setItemAsync("avto05.refreshToken", "ref");
    mockResponse(401, { title: "Unauthorized" });

    await expect(apiFetch("GET", "/me")).rejects.toThrow();
    expect(await SecureStore.getItemAsync("avto05.accessToken")).toBeNull();
    expect(await SecureStore.getItemAsync("avto05.refreshToken")).toBeNull();
  });

  it("serializes JSON body and sets content-type", async () => {
    mockResponse(200, { id: "1" });

    await apiFetch("POST", "/auth/login", { email: "a@b.c", password: "secret123" }, { auth: false });

    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit & { headers: Record<string, string>; body: string }];
    expect(url).toBe("https://test.api/v1/auth/login");
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init.body)).toEqual({ email: "a@b.c", password: "secret123" });
  });
});
