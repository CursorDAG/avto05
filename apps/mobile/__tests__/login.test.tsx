import { describe, expect, it, jest, beforeEach } from "@jest/globals";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type ReactNS from "react";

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

let mockCaptchaToken = "test-captcha-token";
jest.mock("../components/CaptchaSlider", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require("react") as typeof ReactNS;
  return {
    CaptchaSlider: ({ onToken }: { onToken: (token: string) => void }) => {
      // Как у настоящей капчи: пропуск выдаётся один раз, после прохождения.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      React.useEffect(() => onToken(mockCaptchaToken), []);
      return null;
    },
  };
});

import { authApi } from "../lib/api/auth";
import LoginScreen from "../app/auth/login";
import { SessionProvider } from "../lib/session";

describe("LoginScreen", () => {
  beforeEach(() => {
    mockReplace.mockReset();
    mockCaptchaToken = "test-captcha-token";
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
      captchaToken: "test-captcha-token",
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

  it("does not log in until the captcha is passed", async () => {
    mockCaptchaToken = "";
    const loginSpy = jest.spyOn(authApi, "login").mockClear();

    const { getByTestId } = renderScreen();
    fireEvent.changeText(getByTestId("login-email"), "user@avto05.ru");
    fireEvent.changeText(getByTestId("login-password"), "Secret123!");
    fireEvent.press(getByTestId("login-submit"));

    await new Promise((r) => setTimeout(r, 50));
    expect(loginSpy).not.toHaveBeenCalled();
  });
});
