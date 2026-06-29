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
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush, back: jest.fn() }),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

import { authApi } from "../lib/api/auth";
import RegisterScreen from "../app/auth/register";
import { SessionProvider } from "../lib/session";

describe("RegisterScreen", () => {
  beforeEach(() => {
    mockReplace.mockReset();
    mockPush.mockReset();
    jest.spyOn(authApi, "me").mockRejectedValue(new Error("not authed"));
  });

  function renderScreen() {
    return render(
      <SessionProvider>
        <RegisterScreen />
      </SessionProvider>,
    );
  }

  it("renders all required inputs and submit button", () => {
    const { getByTestId } = renderScreen();
    expect(getByTestId("register-name")).toBeTruthy();
    expect(getByTestId("register-email")).toBeTruthy();
    expect(getByTestId("register-password")).toBeTruthy();
    expect(getByTestId("register-password-confirm")).toBeTruthy();
    expect(getByTestId("register-submit")).toBeTruthy();
  });

  it("does not submit with empty email (zod validation)", async () => {
    const registerSpy = jest.spyOn(authApi, "register").mockResolvedValue({
      userId: "u1",
      emailVerificationRequired: true,
    });

    const { getByTestId } = renderScreen();
    fireEvent.press(getByTestId("register-submit"));

    // Дать react-hook-form шанс отвалидироваться
    await new Promise((r) => setTimeout(r, 50));
    expect(registerSpy).not.toHaveBeenCalled();
  });

  it("calls authApi.register and navigates on success", async () => {
    const registerSpy = jest.spyOn(authApi, "register").mockResolvedValue({
      userId: "u1",
      emailVerificationRequired: true,
    });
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
    fireEvent.changeText(getByTestId("register-name"), "Тест Тестов");
    fireEvent.changeText(getByTestId("register-email"), "user@avto05.ru");
    fireEvent.changeText(getByTestId("register-password"), "Secret123!");
    fireEvent.changeText(getByTestId("register-password-confirm"), "Secret123!");
    fireEvent.press(getByTestId("register-submit"));

    await waitFor(() => expect(registerSpy).toHaveBeenCalled());
    expect(registerSpy.mock.calls[0]![0]).toMatchObject({
      email: "user@avto05.ru",
      password: "Secret123!",
      name: "Тест Тестов",
    });
    await waitFor(() => expect(loginSpy).toHaveBeenCalled());
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(tabs)"));
  });

  it("shows error on failed registration", async () => {
    jest.spyOn(authApi, "register").mockRejectedValue(new Error("Email already in use"));

    const { getByTestId, findByTestId } = renderScreen();
    fireEvent.changeText(getByTestId("register-name"), "Существующий");
    fireEvent.changeText(getByTestId("register-email"), "dup@avto05.ru");
    fireEvent.changeText(getByTestId("register-password"), "Secret123!");
    fireEvent.changeText(getByTestId("register-password-confirm"), "Secret123!");
    fireEvent.press(getByTestId("register-submit"));

    const err = await findByTestId("register-submit-error");
    expect(err).toBeTruthy();
  });
});
