import Constants from "expo-constants";

import { clearTokens, getAccessToken } from "./auth";

const DEFAULT_BASE_URL = "http://localhost:4000/v1";

function resolveBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (typeof fromEnv === "string" && fromEnv.length > 0) return fromEnv;
  const extra = (Constants.expoConfig?.extra ?? {}) as { apiBaseUrl?: string };
  return extra.apiBaseUrl ?? DEFAULT_BASE_URL;
}

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, message: string, body: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

export type ApiFetchOptions = {
  auth?: boolean;
  signal?: AbortSignal;
  headers?: Record<string, string>;
};

export async function apiFetch<T>(
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
  path: string,
  body?: unknown,
  options: ApiFetchOptions = {},
): Promise<T> {
  const baseUrl = resolveBaseUrl();
  const url = path.startsWith("http") ? path : `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;

  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Platform": "mobile",
    ...(options.headers ?? {}),
  };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const useAuth = options.auth ?? true;
  if (useAuth) {
    const token = await getAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const res = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: options.signal,
  });

  if (res.status === 401 && useAuth) {
    await clearTokens();
  }

  // Ошибки API приходят как application/problem+json — их тело тоже нужно разобрать.
  const isJson = (res.headers.get("content-type") ?? "").includes("json");
  const payload: unknown = isJson ? await res.json().catch(() => null) : await res.text().catch(() => null);

  if (!res.ok) {
    const message =
      isJson && payload && typeof payload === "object" && "title" in payload && typeof (payload as { title: unknown }).title === "string"
        ? (payload as { title: string }).title
        : `HTTP ${res.status}`;
    throw new ApiError(res.status, message, payload);
  }

  return payload as T;
}
