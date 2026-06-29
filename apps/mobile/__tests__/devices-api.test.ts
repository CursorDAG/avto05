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

import { devicesApi } from "../lib/api/devices";

describe("devicesApi", () => {
  const fetchMock = jest.fn() as jest.MockedFunction<typeof fetch>;
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    fetchMock.mockReset();
    (SecureStore as unknown as { __reset: () => void }).__reset();
    await SecureStore.setItemAsync("avto05.accessToken", "tok-dev");
    (globalThis as { fetch: typeof fetch }).fetch = fetchMock as unknown as typeof fetch;
  });

  afterAll(() => {
    (globalThis as { fetch: typeof fetch }).fetch = originalFetch;
  });

  function mockOk(body: unknown, status = 200) {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status,
      headers: { get: () => "application/json" },
      json: async () => body,
      text: async () => JSON.stringify(body),
    } as unknown as Response);
  }

  it("register → POST /me/devices with body and Bearer", async () => {
    mockOk({
      id: "dev-1",
      platform: "IOS",
      appVersion: "0.1.0",
      lastSeen: "2026-05-03T00:00:00Z",
      createdAt: "2026-05-03T00:00:00Z",
    });

    const result = await devicesApi.register({
      platform: "IOS",
      token: "ExponentPushToken[xyz]",
      appVersion: "0.1.0",
    });

    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit & { headers: Record<string, string>; body?: string }];
    expect(url).toBe("https://test.api/v1/me/devices");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer tok-dev");
    expect(JSON.parse(init.body!)).toEqual({
      platform: "IOS",
      token: "ExponentPushToken[xyz]",
      appVersion: "0.1.0",
    });
    expect(result.id).toBe("dev-1");
  });

  it("unregister → DELETE /me/devices/:id with encoded id", async () => {
    mockOk(null, 204);

    await devicesApi.unregister("dev/with space");

    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit & { headers: Record<string, string> }];
    expect(url).toBe("https://test.api/v1/me/devices/dev%2Fwith%20space");
    expect(init.method).toBe("DELETE");
    expect(init.headers.Authorization).toBe("Bearer tok-dev");
  });
});
