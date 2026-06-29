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
import { postDraft } from "../lib/state/postDraft";
import { submitDraft } from "../lib/state/postSubmit";

describe("submitDraft happy path", () => {
  const fetchMock = jest.fn() as jest.MockedFunction<typeof fetch>;
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    fetchMock.mockReset();
    (SecureStore as unknown as { __reset: () => void }).__reset();
    await SecureStore.setItemAsync("avto05.accessToken", "tok-1");
    (globalThis as { fetch: typeof fetch }).fetch = fetchMock as unknown as typeof fetch;
    postDraft.reset();
  });

  afterAll(() => {
    (globalThis as { fetch: typeof fetch }).fetch = originalFetch;
  });

  function jsonResponse(body: unknown, status = 200) {
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: () => "application/json" },
      json: async () => body,
      text: async () => JSON.stringify(body),
    } as unknown as Response;
  }

  function blobResponse() {
    return {
      ok: true,
      status: 200,
      blob: async () => new Blob(["x"]),
      text: async () => "",
      headers: { get: () => "application/octet-stream" },
    } as unknown as Response;
  }

  function emptyOk(status = 200) {
    return {
      ok: true,
      status,
      text: async () => "",
      headers: { get: () => "application/xml" },
    } as unknown as Response;
  }

  it("creates draft, uploads 2 photos, confirms, submits, returns shortId", async () => {
    postDraft.setBasics({ brandName: "Toyota", brandId: "toyota", modelName: "Camry", modelId: "camry", year: 2018 });
    postDraft.setDetails({ mileage: 100000, color: "белый", condition: "USED" });
    postDraft.setDescription({
      title: "Toyota Camry 2018 идеальное состояние",
      description: "Машина в идеальном состоянии без ДТП, один владелец, всё работает",
      price: 1500000,
      regionId: "reg-1",
      cityId: "city-1",
    });
    postDraft.addPhotos([
      { localId: "p-1", uri: "file://a.jpg", width: 1920, height: 1080, mimeType: "image/jpeg", sizeBytes: 100, status: "pending" },
      { localId: "p-2", uri: "file://b.jpg", width: 1920, height: 1080, mimeType: "image/jpeg", sizeBytes: 100, status: "pending" },
    ]);

    fetchMock.mockResolvedValueOnce(jsonResponse({ id: "lid-1", shortId: "abc123" }, 201));
    fetchMock.mockResolvedValue(jsonResponse({ uploadUrl: "https://s3/up", fileKey: "k1", expiresAt: "2026-05-03T20:00:00Z" }));
    fetchMock.mockImplementation(async (url: unknown, init?: RequestInit): Promise<Response> => {
      const u = String(url);
      if (u.endsWith("/listings") && (init?.method ?? "GET") === "POST") {
        return jsonResponse({ id: "lid-1", shortId: "abc123" }, 201);
      }
      if (u.includes("/photos/upload-url")) {
        return jsonResponse({
          uploadUrl: "https://s3/up",
          fileKey: `listings/lid-1/photos/${Math.random()}.jpg`,
          expiresAt: "2026-05-03T20:00:00Z",
        });
      }
      if (u.startsWith("file://")) {
        return blobResponse();
      }
      if (u === "https://s3/up") {
        return emptyOk(204);
      }
      if (u.endsWith("/photos") && init?.method === "POST") {
        return jsonResponse({ id: `photo-${Math.random()}` }, 201);
      }
      if (u.endsWith("/submit")) {
        return jsonResponse({ id: "lid-1", status: "PENDING_MODERATION" });
      }
      if (u.includes("/listings/lid-1") && (init?.method ?? "GET") === "GET") {
        return jsonResponse({ id: "lid-1", shortId: "abc123" });
      }
      return jsonResponse({}, 200);
    });

    const progress: Array<{ uploaded: number; total: number; failed: number }> = [];
    const result = await submitDraft("auto", {
      concurrency: 2,
      onProgress: (p) => progress.push(p),
    });

    expect(result.shortId).toBe("abc123");
    expect(result.listingId).toBe("lid-1");
    const finalProgress = progress[progress.length - 1];
    expect(finalProgress?.uploaded).toBe(2);
    expect(finalProgress?.failed).toBe(0);

    const calls = fetchMock.mock.calls.map(([u, init]) => ({
      url: String(u),
      method: (init as RequestInit | undefined)?.method ?? "GET",
    }));
    expect(calls.some((c) => c.url.endsWith("/listings") && c.method === "POST")).toBe(true);
    expect(calls.filter((c) => c.url.includes("/photos/upload-url")).length).toBe(2);
    expect(calls.filter((c) => c.url.endsWith("/photos") && c.method === "POST").length).toBe(2);
    expect(calls.some((c) => c.url.endsWith("/submit"))).toBe(true);
  });

  it("does not re-create listing if listingId already set", async () => {
    postDraft.setListingId("lid-existing");
    postDraft.addPhotos([
      { localId: "p-1", uri: "file://a.jpg", width: 100, height: 100, mimeType: "image/jpeg", sizeBytes: 100, status: "pending" },
    ]);

    fetchMock.mockImplementation(async (url: unknown, init?: RequestInit): Promise<Response> => {
      const u = String(url);
      if (u.endsWith("/listings") && (init?.method ?? "GET") === "POST") {
        throw new Error("must not create listing twice");
      }
      if (u.includes("/photos/upload-url")) {
        return jsonResponse({ uploadUrl: "https://s3/up", fileKey: "k", expiresAt: "2026-05-03T20:00:00Z" });
      }
      if (u.startsWith("file://")) return blobResponse();
      if (u === "https://s3/up") return emptyOk(204);
      if (u.endsWith("/photos") && init?.method === "POST") return jsonResponse({ id: "ph-1" }, 201);
      if (u.endsWith("/submit")) return jsonResponse({ id: "lid-existing", status: "PENDING_MODERATION" });
      if (u.includes("/listings/lid-existing")) return jsonResponse({ id: "lid-existing", shortId: "exist1" });
      return jsonResponse({}, 200);
    });

    const result = await submitDraft("auto");
    expect(result.listingId).toBe("lid-existing");
  });
});
