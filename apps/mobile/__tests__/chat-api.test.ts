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

import { chatApi } from "../lib/api/chat";

describe("chatApi", () => {
  const fetchMock = jest.fn() as jest.MockedFunction<typeof fetch>;
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    fetchMock.mockReset();
    (SecureStore as unknown as { __reset: () => void }).__reset();
    await SecureStore.setItemAsync("avto05.accessToken", "tok-chat");
    (globalThis as { fetch: typeof fetch }).fetch = fetchMock as unknown as typeof fetch;
  });

  afterAll(() => {
    (globalThis as { fetch: typeof fetch }).fetch = originalFetch;
  });

  function mockOk(body: unknown) {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => "application/json" },
      json: async () => body,
      text: async () => JSON.stringify(body),
    } as unknown as Response);
  }

  function callInit(idx = 0): [string, RequestInit & { headers: Record<string, string>; body?: string }] {
    return fetchMock.mock.calls[idx]! as [string, RequestInit & { headers: Record<string, string>; body?: string }];
  }

  it("listConversations → GET /conversations?limit=N with Bearer", async () => {
    mockOk({ items: [], page: { nextCursor: null, limit: 20 } });
    await chatApi.listConversations();
    const [url, init] = callInit();
    expect(url).toBe("https://test.api/v1/conversations?limit=20");
    expect(init.method).toBe("GET");
    expect(init.headers.Authorization).toBe("Bearer tok-chat");
  });

  it("listConversations passes cursor", async () => {
    mockOk({ items: [], page: { nextCursor: null, limit: 5 } });
    await chatApi.listConversations("cur-1", 5);
    const [url] = callInit();
    expect(url).toBe("https://test.api/v1/conversations?limit=5&cursor=cur-1");
  });

  it("getMessages → GET /conversations/:id/messages", async () => {
    mockOk({ items: [], page: { nextCursor: null, limit: 30 } });
    await chatApi.getMessages("conv-1", "c2", 15);
    const [url, init] = callInit();
    expect(url).toBe("https://test.api/v1/conversations/conv-1/messages?limit=15&cursor=c2");
    expect(init.method).toBe("GET");
  });

  it("sendMessage → POST body with clientMessageId", async () => {
    mockOk({ id: "m1", conversationId: "conv-1" });
    await chatApi.sendMessage("conv-1", { body: "hi", clientMessageId: "cli-1" });
    const [url, init] = callInit();
    expect(url).toBe("https://test.api/v1/conversations/conv-1/messages");
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init.body!)).toEqual({ body: "hi", clientMessageId: "cli-1" });
  });

  it("markRead → POST /conversations/:id/read", async () => {
    mockOk({ unreadCount: 0 });
    await chatApi.markRead("conv-1");
    const [url, init] = callInit();
    expect(url).toBe("https://test.api/v1/conversations/conv-1/read");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body!)).toEqual({});
  });

  it("ensureConversation → POST /conversations/start { listingId }", async () => {
    mockOk({ conversationId: "conv-new", created: true });
    const res = await chatApi.ensureConversation("lst-1");
    const [url, init] = callInit();
    expect(url).toBe("https://test.api/v1/conversations/start");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body!)).toEqual({ listingId: "lst-1" });
    expect(res.conversationId).toBe("conv-new");
  });
});
