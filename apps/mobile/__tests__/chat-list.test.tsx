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

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
}));

jest.mock("../lib/session", () => ({
  useSession: () => ({
    isReady: true,
    isAuthenticated: false,
    user: null,
    login: jest.fn(),
    logout: jest.fn(),
    refreshMe: jest.fn(),
  }),
}));

import { chatApi, type ConversationListItem } from "../lib/api/chat";
import ChatListScreen from "../app/chat/index";

const sample: ConversationListItem[] = [
  {
    id: "c1",
    listingId: "l1",
    listingTitle: "BMW X5",
    listingCoverUrl: null,
    buyerId: "u1",
    sellerId: "u2",
    counterpartName: "Алина",
    counterpartAvatarUrl: null,
    lastMessagePreview: "Когда удобно посмотреть?",
    lastMessageAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    unreadCount: 2,
    closedAt: null,
    createdAt: new Date().toISOString(),
  },
  {
    id: "c2",
    listingId: "l2",
    listingTitle: "Lada Vesta",
    listingCoverUrl: null,
    buyerId: "u1",
    sellerId: "u3",
    counterpartName: "Магомед",
    counterpartAvatarUrl: null,
    lastMessagePreview: null,
    lastMessageAt: null,
    unreadCount: 0,
    closedAt: null,
    createdAt: new Date().toISOString(),
  },
];

describe("ChatListScreen", () => {
  beforeEach(() => {
    mockPush.mockReset();
  });

  it("renders conversations from API", async () => {
    jest.spyOn(chatApi, "listConversations").mockResolvedValue({
      items: sample,
      page: { nextCursor: null, limit: 20 },
    });

    const { findByTestId, getByTestId } = render(<ChatListScreen />);

    await findByTestId("chat-row-c1");
    expect(getByTestId("chat-row-c2")).toBeTruthy();
    expect(getByTestId("chat-row-c1-badge")).toBeTruthy();
  });

  it("shows empty state when no conversations", async () => {
    jest.spyOn(chatApi, "listConversations").mockResolvedValue({
      items: [],
      page: { nextCursor: null, limit: 20 },
    });

    const { findByTestId } = render(<ChatListScreen />);
    await findByTestId("chat-list-empty");
  });

  it("refreshes on pull-to-refresh", async () => {
    const spy = jest.spyOn(chatApi, "listConversations").mockResolvedValue({
      items: sample,
      page: { nextCursor: null, limit: 20 },
    });

    const { findByTestId, getByTestId } = render(<ChatListScreen />);
    await findByTestId("chat-row-c1");
    spy.mockClear();

    const list = getByTestId("chat-list");
    const refreshControl = (list.props as { refreshControl: { props: { onRefresh: () => void } } })
      .refreshControl;
    await act(async () => {
      refreshControl.props.onRefresh();
    });

    await waitFor(() => expect(spy).toHaveBeenCalled());
  });

  it("navigates to conversation on row press", async () => {
    jest.spyOn(chatApi, "listConversations").mockResolvedValue({
      items: sample,
      page: { nextCursor: null, limit: 20 },
    });

    const { findByTestId } = render(<ChatListScreen />);
    const row = await findByTestId("chat-row-c1");
    fireEvent.press(row);

    expect(mockPush).toHaveBeenCalledWith({ pathname: "/chat/[id]", params: { id: "c1" } });
  });
});
