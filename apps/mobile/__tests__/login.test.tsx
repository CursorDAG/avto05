import { describe, expect, it, jest, beforeEach } from "@jest/globals";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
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

import { authApi } from "../lib/api/auth";
import LoginScreen from "../app/auth/login";
import { SessionProvider } from "../lib/session";

describe("LoginScreen", () => {
  beforeEach(() => {
    mockReplace.mockReset();
    jest.spyOn(authApi, "me").mockRejectedValue(new Error("not authed"));
  });

  function renderScreen() {
    return render(
      <SessionProvider>
        <LoginScreen />
      </SessionProvider>,
    );
  }

  it("renders email and password inputs", () => {
    const { getByTestId } = renderScreen();
    expect(getByTestId("login-email")).toBeTruthy();
    expect(getByTestId("login-password")).toBeTruthy();
    expect(getByTestId("login-submit")).toBeTruthy();
  });

  it("calls authApi.login with valid input and navigates to tabs", async () => {
    const loginSpy = jest.spyOn(authApi, "login").mockResolvedValue({
      accessToken: "a",
      refreshToken: "r",
      expiresIn: 900,
      user: {
        id: "u1",
        email: "user@avto05.ru",
        name: "User",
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
      } as never,
    } as never);

    const { getByTestId } = renderScreen();
    fireEvent.changeText(getByTestId("login-email"), "user@avto05.ru");
    fireEvent.changeText(getByTestId("login-password"), "Secret123!");
    fireEvent.press(getByTestId("login-submit"));

    await waitFor(() => expect(loginSpy).toHaveBeenCalled());
    expect(loginSpy.mock.calls[0]![0]).toMatchObject({
      email: "user@avto05.ru",
      password: "Secret123!",
    });
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(tabs)"));
  });

  it("shows error message on 401", async () => {
    jest.spyOn(authApi, "login").mockRejectedValue(new Error("Invalid credentials"));

    const { getByTestId, findByTestId } = renderScreen();
    fireEvent.changeText(getByTestId("login-email"), "user@avto05.ru");
    fireEvent.changeText(getByTestId("login-password"), "WrongPass1!");
    fireEvent.press(getByTestId("login-submit"));

    const err = await findByTestId("login-submit-error");
    expect(err).toBeTruthy();
  });
});
