import type { Router } from "expo-router";

export type ParsedDeepLink =
  | { route: "/listing/[shortId]"; params: { shortId: string } }
  | { route: "/chat/[id]"; params: { id: string } }
  | { route: "/(tabs)/search"; params: Record<string, string> }
  | { route: "/(tabs)"; params: Record<string, never> }
  | null;

const HOST_ALLOWLIST = new Set(["avto05.ru", "www.avto05.ru"]);
const SCHEMES = new Set(["avto05:", "https:", "http:"]);

function tryParseUrl(input: string): URL | null {
  try {
    return new URL(input);
  } catch {
    return null;
  }
}

function extractPathSegments(pathname: string): string[] {
  return pathname.split("/").filter((seg) => seg.length > 0);
}

export function parseUrl(input: string): ParsedDeepLink {
  const url = tryParseUrl(input);
  if (!url) return null;
  if (!SCHEMES.has(url.protocol)) return null;

  if (url.protocol === "https:" || url.protocol === "http:") {
    if (!HOST_ALLOWLIST.has(url.hostname.toLowerCase())) return null;
  }

  const segments =
    url.protocol === "avto05:"
      ? [url.hostname, ...extractPathSegments(url.pathname)].filter((s) => s.length > 0)
      : extractPathSegments(url.pathname);
  const query: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    query[key] = value;
  });

  if (segments.length === 0) {
    return { route: "/(tabs)", params: {} };
  }

  if (segments[0] === "listing" && segments[1]) {
    return { route: "/listing/[shortId]", params: { shortId: segments[1] } };
  }

  if (segments[0] === "chat" && segments[1]) {
    return { route: "/chat/[id]", params: { id: segments[1] } };
  }

  if (segments[0] === "search") {
    return { route: "/(tabs)/search", params: query };
  }

  return null;
}

export function handleIncomingUrl(url: string, router: Router): boolean {
  const parsed = parseUrl(url);
  if (!parsed) return false;

  switch (parsed.route) {
    case "/listing/[shortId]":
      router.push({ pathname: "/listing/[shortId]", params: parsed.params });
      return true;
    case "/chat/[id]":
      router.push({ pathname: "/chat/[id]", params: parsed.params });
      return true;
    case "/(tabs)/search":
      router.push({ pathname: "/(tabs)/search", params: parsed.params });
      return true;
    case "/(tabs)":
      router.push("/(tabs)");
      return true;
    default:
      return false;
  }
}
