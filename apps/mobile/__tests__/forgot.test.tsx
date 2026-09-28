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

jest.mock("../components/CaptchaSlider", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require("react") as typeof ReactNS;
  return {
    CaptchaSlider: ({ onToken }: { onToken: (token: string) => void }) => {
      // Как у настоящей капчи: пропуск выдаётся один раз, после прохождения.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      React.useEffect(() => onToken("test-captcha-token"), []);
      return null;
    },
  };
});

import { authApi } from "../lib/api/auth";
import ForgotScreen from "../app/auth/forgot";

describe("ForgotScreen", () => {
  beforeEach(() => {
    mockReplace.mockReset();
  });

  it("renders email input and submit", () => {
    const { getByTestId } = render(<ForgotScreen />);
    expect(getByTestId("forgot-email")).toBeTruthy();
    expect(getByTestId("forgot-submit")).toBeTruthy();
  });

  it("calls authApi.forgotPassword and shows success state", async () => {
    const spy = jest.spyOn(authApi, "forgotPassword").mockResolvedValue(undefined);

    const { getByTestId, findByTestId } = render(<ForgotScreen />);
    fireEvent.changeText(getByTestId("forgot-email"), "user@avto05.ru");
    fireEvent.press(getByTestId("forgot-submit"));

    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(spy.mock.calls[0]![0]).toMatchObject({
      email: "user@avto05.ru",
      captchaToken: "test-captcha-token",
    });

    const success = await findByTestId("forgot-success");
    expect(success).toBeTruthy();
  });

  it("shows error message on backend failure", async () => {
    jest.spyOn(authApi, "forgotPassword").mockRejectedValue(new Error("Network down"));

    const { getByTestId, findByTestId } = render(<ForgotScreen />);
    fireEvent.changeText(getByTestId("forgot-email"), "user@avto05.ru");
    fireEvent.press(getByTestId("forgot-submit"));

    const err = await findByTestId("forgot-submit-error");
    expect(err).toBeTruthy();
  });
});
