import { describe, expect, it, jest, beforeEach } from "@jest/globals";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import React from "react";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => "tok"),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("expo-constants", () => ({
  default: { expoConfig: { extra: { apiBaseUrl: "https://test.api/v1" } } },
}));

const mockBack = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ id: "conv-1" }),
}));

const currentUser = {
  id: "user-me",
  email: "me@avto05.ru",
  name: "Я",
  avatarUrl: null,
  rating: 0,
  reviewsCount: 0,
  isDealer: false,
  region: null,
  city: null,
  createdAt: "2026-05-03T00:00:00Z",
  emailVerifiedAt: null,
  role: "USER" as const,
  status: "ACTIVE" as const,
};

jest.mock("../lib/session", () => ({
  useSession: () => ({
    isReady: true,
    isAuthenticated: true,
    user: currentUser,
    login: jest.fn(),
    logout: jest.fn(),
    refreshMe: jest.fn(),
  }),
}));

type Handler = (...args: unknown[]) => void;

function createMockSocket() {
  const handlers = new Map<string, Set<Handler>>();
  const emitted: Array<{ event: string; payload: unknown }> = [];
  return {
    connected: true,
    emitted,
    on(event: string, cb: Handler) {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event)!.add(cb);
      return this;
    },
    off(event: string, cb?: Handler) {
      if (!cb) handlers.delete(event);
      else handlers.get(event)?.delete(cb);
      return this;
    },
    emit(event: string, payload?: unknown) {
      emitted.push({ event, payload });
      return this;
    },
    disconnect() {
      handlers.clear();
    },
    trigger(event: string, payload: unknown) {
      handlers.get(event)?.forEach((h) => h(payload));
    },
  };
}

const mockSocket = createMockSocket();

import type * as SocketModule from "../lib/socket";

jest.mock("../lib/socket", () => {
  const actual: typeof SocketModule = jest.requireActual("../lib/socket");
  return {
    ...actual,
    connectChatSocket: () => mockSocket,
    disconnectChatSocket: () => mockSocket.disconnect(),
    getChatSocket: () => mockSocket,
  };
});

import { chatApi, type ChatMessageItem, type ConversationListItem } from "../lib/api/chat";
import ConversationScreen from "../app/chat/[id]";

const conv: ConversationListItem = {
  id: "conv-1",
  listingId: "lst-1",
  listingTitle: "Toyota Camry",
  listingCoverUrl: null,
  buyerId: "user-me",
  sellerId: "user-peer",
  counterpartName: "Петр",
  counterpartAvatarUrl: null,
  lastMessagePreview: "Здравствуйте",
  lastMessageAt: new Date().toISOString(),
  unreadCount: 0,
  closedAt: null,
  createdAt: new Date().toISOString(),
};

const initialMessages: ChatMessageItem[] = [
  {
    id: "m1",
    conversationId: "conv-1",
    authorId: "user-peer",
    body: "Здравствуйте",
    attachmentUrls: [],
    systemType: null,
    flaggedPii: false,
    readAt: null,
    createdAt: new Date(Date.now() - 60_000).toISOString(),
  },
];

describe("ConversationScreen", () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    mockBack.mockReset();
    mockSocket.emitted.length = 0;
    mockSocket.disconnect();
  });

  function setupApi() {
    jest.spyOn(chatApi, "getConversation").mockResolvedValue(conv);
    jest.spyOn(chatApi, "getMessages").mockResolvedValue({
      items: initialMessages,
      page: { nextCursor: null, limit: 30 },
    });
    jest.spyOn(chatApi, "markRead").mockResolvedValue({ unreadCount: 0 });
  }

  it("sends a message optimistically and replaces on success", async () => {
    setupApi();
    const sendSpy = jest.spyOn(chatApi, "sendMessage").mockImplementation(async (id, body) => {
      return {
        id: "m-server-1",
        conversationId: id,
        authorId: "user-me",
        body: body.body,
        attachmentUrls: [],
        systemType: null,
        flaggedPii: false,
        readAt: null,
        createdAt: new Date().toISOString(),
      };
    });

    const { findByTestId, getByTestId, queryByTestId } = render(<ConversationScreen />);
    await findByTestId(`chat-message-m1`);

    fireEvent.changeText(getByTestId("chat-input"), "Привет");
    fireEvent.press(getByTestId("chat-send"));

    await waitFor(() => expect(sendSpy).toHaveBeenCalled());
    expect(sendSpy.mock.calls[0]![0]).toBe("conv-1");
    expect(sendSpy.mock.calls[0]![1].body).toBe("Привет");

    await findByTestId("chat-message-m-server-1");
    expect(queryByTestId("chat-input")?.props.value).toBe("");
  });

  it("appends incoming message from socket `message:new`", async () => {
    setupApi();

    const { findByTestId } = render(<ConversationScreen />);
    await findByTestId("chat-message-m1");

    act(() => {
      mockSocket.trigger("message:new", {
        id: "m2",
        conversationId: "conv-1",
        authorId: "user-peer",
        body: "Ещё одно",
        attachmentUrls: [],
        systemType: null,
        flaggedPii: false,
        readAt: null,
        createdAt: new Date().toISOString(),
      });
    });

    await findByTestId("chat-message-m2");
  });

  it("emits `typing` event on input change", async () => {
    setupApi();

    const { findByTestId, getByTestId } = render(<ConversationScreen />);
    await findByTestId("chat-message-m1");

    fireEvent.changeText(getByTestId("chat-input"), "печатаю");

    await waitFor(() =>
      expect(mockSocket.emitted.some((e) => e.event === "typing")).toBe(true),
    );
  });

  it("disables send button when input is empty", async () => {
    setupApi();
    const sendSpy = jest.spyOn(chatApi, "sendMessage");

    const { findByTestId, getByTestId } = render(<ConversationScreen />);
    await findByTestId("chat-message-m1");

    fireEvent.press(getByTestId("chat-send"));
    expect(sendSpy).not.toHaveBeenCalled();
  });
});
