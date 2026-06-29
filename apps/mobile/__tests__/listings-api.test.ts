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

import { buildListingsQuery, listingsApi } from "../lib/api/listings";

describe("listingsApi", () => {
  const fetchMock = jest.fn() as jest.MockedFunction<typeof fetch>;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    fetchMock.mockReset();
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

  describe("buildListingsQuery", () => {
    it("returns empty string for empty params", () => {
      expect(buildListingsQuery({})).toBe("");
    });

    it("encodes scalar filters", () => {
      const qs = buildListingsQuery({
        q: "bmw x5",
        brandId: "b1",
        modelId: "m1",
        regionId: "r1",
        priceFrom: 500_000,
        priceTo: 2_000_000,
        yearFrom: 2015,
        yearTo: 2024,
        limit: 30,
        cursor: "abc",
      });
      expect(qs.startsWith("?")).toBe(true);
      const params = new URLSearchParams(qs.slice(1));
      expect(params.get("q")).toBe("bmw x5");
      expect(params.get("brandId")).toBe("b1");
      expect(params.get("modelId")).toBe("m1");
      expect(params.get("regionId")).toBe("r1");
      expect(params.get("priceFrom")).toBe("500000");
      expect(params.get("priceTo")).toBe("2000000");
      expect(params.get("yearFrom")).toBe("2015");
      expect(params.get("yearTo")).toBe("2024");
      expect(params.get("limit")).toBe("30");
      expect(params.get("cursor")).toBe("abc");
    });

    it("repeats array filters", () => {
      const qs = buildListingsQuery({ transmission: ["AUTOMATIC", "MANUAL"] });
      const params = new URLSearchParams(qs.slice(1));
      expect(params.getAll("transmission")).toEqual(["AUTOMATIC", "MANUAL"]);
    });

    it("encodes booleans as strings", () => {
      const qs = buildListingsQuery({ onlyWithPhoto: true });
      const params = new URLSearchParams(qs.slice(1));
      expect(params.get("onlyWithPhoto")).toBe("true");
    });

    it("skips undefined and empty values", () => {
      const qs = buildListingsQuery({ q: undefined, brandId: "" });
      expect(qs).toBe("");
    });
  });

  it("list() hits /listings with built query string", async () => {
    mockJson({ items: [], page: { nextCursor: null, limit: 20 } });

    await listingsApi.list({ brandId: "b1", limit: 20 });

    const [url] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(url.startsWith("https://test.api/v1/listings?")).toBe(true);
    const params = new URLSearchParams(url.split("?")[1]);
    expect(params.get("brandId")).toBe("b1");
    expect(params.get("limit")).toBe("20");
  });

  it("byShortId() returns parsed listing", async () => {
    const listing = {
      id: "id-1",
      shortId: "AV5K9Q",
      title: "BMW X5",
      price: "1500000.00",
      currency: "RUB",
    };
    mockJson(listing);

    const res = await listingsApi.byShortId("AV5K9Q");

    const [url] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe("https://test.api/v1/listings/AV5K9Q");
    expect(res).toEqual(listing);
  });

  it("similar() hits /listings/:id/similar with limit", async () => {
    mockJson({ items: [], page: { nextCursor: null, limit: 12 } });

    await listingsApi.similar("id-1", 6);

    const [url] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe("https://test.api/v1/listings/id-1/similar?limit=6");
  });
});
