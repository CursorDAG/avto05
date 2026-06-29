import { describe, expect, it, jest } from "@jest/globals";

import { parseUrl, handleIncomingUrl } from "../lib/deeplinks";

describe("parseUrl — https universal links", () => {
  it("parses /listing/<shortId>", () => {
    expect(parseUrl("https://avto05.ru/listing/abc123")).toEqual({
      route: "/listing/[shortId]",
      params: { shortId: "abc123" },
    });
  });

  it("parses www subdomain", () => {
    expect(parseUrl("https://www.avto05.ru/listing/xyz")).toEqual({
      route: "/listing/[shortId]",
      params: { shortId: "xyz" },
    });
  });

  it("parses /chat/<id>", () => {
    expect(parseUrl("https://avto05.ru/chat/conv-42")).toEqual({
      route: "/chat/[id]",
      params: { id: "conv-42" },
    });
  });

  it("parses /search with query params", () => {
    expect(parseUrl("https://avto05.ru/search?brand=toyota&year=2020")).toEqual({
      route: "/(tabs)/search",
      params: { brand: "toyota", year: "2020" },
    });
  });

  it("rejects foreign hosts", () => {
    expect(parseUrl("https://evil.com/listing/abc")).toBeNull();
  });
});

describe("parseUrl — avto05:// scheme", () => {
  it("parses avto05://listing/<id>", () => {
    expect(parseUrl("avto05://listing/abc")).toEqual({
      route: "/listing/[shortId]",
      params: { shortId: "abc" },
    });
  });

  it("parses avto05://chat/<id>", () => {
    expect(parseUrl("avto05://chat/42")).toEqual({
      route: "/chat/[id]",
      params: { id: "42" },
    });
  });
});

describe("parseUrl — edge cases", () => {
  it("returns null on garbage input", () => {
    expect(parseUrl("not a url")).toBeNull();
    expect(parseUrl("")).toBeNull();
  });

  it("returns null on unknown route", () => {
    expect(parseUrl("https://avto05.ru/unknown/path")).toBeNull();
  });

  it("returns tabs route on root", () => {
    expect(parseUrl("https://avto05.ru/")).toEqual({
      route: "/(tabs)",
      params: {},
    });
  });

  it("rejects unsupported schemes", () => {
    expect(parseUrl("ftp://avto05.ru/listing/abc")).toBeNull();
  });
});

describe("handleIncomingUrl", () => {
  const makeRouter = () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => false),
    setParams: jest.fn(),
    dismiss: jest.fn(),
    dismissAll: jest.fn(),
    navigate: jest.fn(),
    canDismiss: jest.fn(() => false),
  });

  it("navigates to listing and returns true", () => {
    const router = makeRouter();
    const ok = handleIncomingUrl(
      "https://avto05.ru/listing/abc",
      router as unknown as Parameters<typeof handleIncomingUrl>[1],
    );
    expect(ok).toBe(true);
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/listing/[shortId]",
      params: { shortId: "abc" },
    });
  });

  it("returns false for unknown routes", () => {
    const router = makeRouter();
    const ok = handleIncomingUrl(
      "https://avto05.ru/unknown",
      router as unknown as Parameters<typeof handleIncomingUrl>[1],
    );
    expect(ok).toBe(false);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("navigates to search with params", () => {
    const router = makeRouter();
    handleIncomingUrl(
      "avto05://search?brand=bmw",
      router as unknown as Parameters<typeof handleIncomingUrl>[1],
    );
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/(tabs)/search",
      params: { brand: "bmw" },
    });
  });
});
