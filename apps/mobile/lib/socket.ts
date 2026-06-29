import Constants from "expo-constants";
// @ts-expect-error socket.io-client types доступны после `pnpm install`.
// Пакет добавлен в package.json агентом S6-mobile-chat, install — на пользователе.
import { io } from "socket.io-client";

export interface ChatSocketLike {
  on(event: string, handler: (...args: unknown[]) => void): ChatSocketLike;
  off(event: string, handler?: (...args: unknown[]) => void): ChatSocketLike;
  emit(event: string, payload?: unknown): ChatSocketLike;
  disconnect(): void;
  connected: boolean;
}

export type ChatEventName =
  | "message:new"
  | "message:read"
  | "conversation:updated"
  | "typing"
  | "connect"
  | "disconnect";

function resolveWsUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_WS_URL;
  if (typeof fromEnv === "string" && fromEnv.length > 0) return fromEnv;
  const extra = (Constants.expoConfig?.extra ?? {}) as { wsBaseUrl?: string; apiBaseUrl?: string };
  if (typeof extra.wsBaseUrl === "string" && extra.wsBaseUrl.length > 0) return extra.wsBaseUrl;
  const apiBase = extra.apiBaseUrl ?? "http://localhost:4000/v1";
  return apiBase
    .replace(/^http/, "ws")
    .replace(/\/v1\/?$/, "")
    .replace(/\/$/, "");
}

let singleton: ChatSocketLike | null = null;
let currentToken: string | null = null;

export function connectChatSocket(token: string): ChatSocketLike {
  if (singleton && currentToken === token) return singleton;
  if (singleton) {
    singleton.disconnect();
    singleton = null;
  }
  currentToken = token;

  const socket = io(resolveWsUrl(), {
    path: "/ws",
    transports: ["websocket"],
    auth: { token },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1_000,
    reconnectionDelayMax: 5_000,
  }) as ChatSocketLike;
  singleton = socket;
  return socket;
}

export function disconnectChatSocket(): void {
  if (singleton) {
    singleton.disconnect();
    singleton = null;
    currentToken = null;
  }
}

export function getChatSocket(): ChatSocketLike | null {
  return singleton;
}

export function __setChatSocketForTests(mock: ChatSocketLike | null, token: string | null = null): void {
  singleton = mock;
  currentToken = token;
}

