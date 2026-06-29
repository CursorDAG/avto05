import { describe, expect, it, jest, beforeEach } from "@jest/globals";
import { render, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("expo-constants", () => ({
  default: { expoConfig: { extra: { apiBaseUrl: "https://test.api/v1" } } },
}));

import * as SecureStore from "expo-secure-store";

import { authApi } from "../lib/api/auth";
import { SessionProvider, useSession } from "../lib/session";

const getItemMock = SecureStore.getItemAsync as jest.MockedFunction<
  typeof SecureStore.getItemAsync
>;
const deleteItemMock = SecureStore.deleteItemAsync as jest.MockedFunction<
  typeof SecureStore.deleteItemAsync
>;

function Probe() {
  const { isReady, isAuthenticated, user } = useSession();
  return (
    <Text testID="probe">
      {JSON.stringify({ isReady, isAuthenticated, userId: user?.id ?? null })}
    </Text>
  );
}

describe("SessionProvider bootstrap", () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    getItemMock.mockReset();
    deleteItemMock.mockClear();
  });

  it("calls authApi.me when access token is present", async () => {
    getItemMock.mockResolvedValue("tok-123");
    const meSpy = jest.spyOn(authApi, "me").mockResolvedValue({
      id: "u-42",
      email: "u@avto05.ru",
      name: "U",
      avatarUrl: null,
      rating: 0,
      reviewsCount: 0,
      isDealer: false,
      region: null,
      city: null,
      createdAt: "2026-05-03T00:00:00Z",
      emailVerifiedAt: null,
      role: "USER",
      status: "ACTIVE",
    } as never);

    const { findByTestId } = render(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    );

    await waitFor(() => expect(meSpy).toHaveBeenCalled());
    const probe = await findByTestId("probe");
    await waitFor(() => {
      const state = JSON.parse(String(probe.props.children));
      expect(state.isReady).toBe(true);
      expect(state.isAuthenticated).toBe(true);
      expect(state.userId).toBe("u-42");
    });
  });

  it("becomes ready with null user when no token is stored", async () => {
    getItemMock.mockResolvedValue(null);
    const meSpy = jest.spyOn(authApi, "me").mockResolvedValue({} as never);

    const { findByTestId } = render(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    );

    const probe = await findByTestId("probe");
    await waitFor(() => {
      const state = JSON.parse(String(probe.props.children));
      expect(state.isReady).toBe(true);
      expect(state.isAuthenticated).toBe(false);
      expect(state.userId).toBe(null);
    });
    expect(meSpy).not.toHaveBeenCalled();
  });

  it("clears tokens and stays unauthenticated when /auth/me fails", async () => {
    getItemMock.mockResolvedValue("stale-tok");
    jest.spyOn(authApi, "me").mockRejectedValue(new Error("401"));

    const { findByTestId } = render(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    );

    const probe = await findByTestId("probe");
    await waitFor(() => {
      const state = JSON.parse(String(probe.props.children));
      expect(state.isReady).toBe(true);
      expect(state.isAuthenticated).toBe(false);
    });
    await waitFor(() =>
      expect(deleteItemMock).toHaveBeenCalledWith("avto05.accessToken"),
    );
  });
});
