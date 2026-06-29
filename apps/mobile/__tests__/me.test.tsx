import { describe, expect, it, jest, beforeEach } from "@jest/globals";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => "tok-123"),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("expo-constants", () => ({
  default: { expoConfig: { extra: { apiBaseUrl: "https://test.api/v1" } } },
}));

const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn() }),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

import * as SecureStore from "expo-secure-store";

import { authApi } from "../lib/api/auth";
import MeScreen from "../app/(tabs)/me";
import { SessionProvider } from "../lib/session";

const getItemMock = SecureStore.getItemAsync as jest.MockedFunction<
  typeof SecureStore.getItemAsync
>;
const deleteItemMock = SecureStore.deleteItemAsync as jest.MockedFunction<
  typeof SecureStore.deleteItemAsync
>;

const fakeUser = {
  id: "u1",
  email: "user@avto05.ru",
  name: "Тест Тестов",
  avatarUrl: null,
  rating: 4.5,
  reviewsCount: 7,
  isDealer: false,
  region: "Дагестан",
  city: "Махачкала",
  createdAt: "2026-05-03T00:00:00Z",
  emailVerifiedAt: null,
  role: "USER",
  status: "ACTIVE",
};

describe("MeScreen", () => {
  beforeEach(() => {
    mockReplace.mockReset();
    deleteItemMock.mockClear();
    getItemMock.mockResolvedValue("tok-123");
  });

  it("renders user name and email when authenticated", async () => {
    jest.spyOn(authApi, "me").mockResolvedValue(fakeUser as never);

    const { findByTestId } = render(
      <SessionProvider>
        <MeScreen />
      </SessionProvider>,
    );

    const name = await findByTestId("me-name");
    const email = await findByTestId("me-email");
    expect(name).toBeTruthy();
    expect(email).toBeTruthy();
  });

  it("logout clears tokens and navigates to login", async () => {
    jest.spyOn(authApi, "me").mockResolvedValue(fakeUser as never);
    const logoutSpy = jest.spyOn(authApi, "logout").mockResolvedValue(undefined);

    const { findByTestId } = render(
      <SessionProvider>
        <MeScreen />
      </SessionProvider>,
    );

    const btn = await findByTestId("me-logout");
    fireEvent.press(btn);

    await waitFor(() => expect(logoutSpy).toHaveBeenCalled());
    await waitFor(() =>
      expect(deleteItemMock).toHaveBeenCalledWith("avto05.accessToken"),
    );
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/auth/login"));
  });
});
