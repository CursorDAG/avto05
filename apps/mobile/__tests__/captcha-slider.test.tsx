import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("expo-constants", () => ({
  default: { expoConfig: { extra: { apiBaseUrl: "https://test.api/v1" } } },
}));

import { AccessibilityInfo } from "react-native";

import { CaptchaSlider } from "../components/CaptchaSlider";
import { ApiError } from "../lib/api";
import { authApi } from "../lib/api/auth";
import { t } from "../lib/i18n";

const CHALLENGE = {
  id: "test-challenge-id-0001",
  background: "data:image/jpeg;base64,AA==",
  piece: "data:image/png;base64,AA==",
  width: 320,
  height: 160,
  pieceWidth: 72,
  expiresIn: 180,
};

function track() {
  return screen.getByTestId("captcha-slider-track");
}

function a11yAction(actionName: string): void {
  fireEvent(track(), "accessibilityAction", { nativeEvent: { actionName } });
}

// PanResponder считает смещение по touchHistory, поэтому жест собираем из тех же полей.
function touch(pageX: number, previousPageX: number, timestamp: number) {
  return {
    touchHistory: {
      numberActiveTouches: 1,
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: timestamp,
      touchBank: [
        {
          touchActive: true,
          startPageX: 10,
          startPageY: 10,
          startTimeStamp: 1,
          currentPageX: pageX,
          currentPageY: 10,
          currentTimeStamp: timestamp,
          previousPageX,
          previousPageY: 10,
          previousTimeStamp: timestamp - 1,
        },
      ],
    },
  };
}

async function renderReady() {
  const onToken = jest.fn<(token: string) => void>();
  render(<CaptchaSlider onToken={onToken} />);
  await screen.findByText(t.auth.captcha.idle);
  return onToken;
}

describe("CaptchaSlider", () => {
  beforeEach(() => {
    jest.spyOn(authApi, "captcha").mockReset().mockResolvedValue(CHALLENGE);
    jest.spyOn(authApi, "verifyCaptcha").mockReset();
    jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockReset()
      .mockImplementation(() => undefined);
  });

  it("verifies the position chosen with a screen reader and hands over the pass", async () => {
    jest.spyOn(authApi, "verifyCaptcha").mockResolvedValue({ token: "pass-token", expiresIn: 300 });
    const onToken = await renderReady();
    expect(onToken).toHaveBeenLastCalledWith("");

    a11yAction("increment");
    expect(track().props.accessibilityValue).toMatchObject({ now: 3 });
    a11yAction("activate");

    await screen.findByText(t.auth.captcha.valid);
    expect(authApi.verifyCaptcha).toHaveBeenCalledWith({ id: CHALLENGE.id, x: 8 });
    expect(onToken).toHaveBeenLastCalledWith("pass-token");
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(t.auth.captcha.valid);
  });

  it("commits the dragged position on release", async () => {
    jest.spyOn(authApi, "verifyCaptcha").mockResolvedValue({ token: "pass-token", expiresIn: 300 });
    await renderReady();
    // 292 = 248 px хода фрагмента + 44 px ползунка: смещение пальца совпадает с x.
    fireEvent(track(), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 292, height: 44 } },
    });
    fireEvent(track(), "responderGrant", touch(10, 10, 1));
    fireEvent(track(), "responderMove", touch(110, 10, 2));
    fireEvent(track(), "responderRelease", touch(110, 110, 3));

    await screen.findByText(t.auth.captcha.valid);
    expect(authApi.verifyCaptcha).toHaveBeenCalledTimes(1);
    expect(authApi.verifyCaptcha).toHaveBeenCalledWith({ id: CHALLENGE.id, x: 100 });
  });

  it("shows a mismatch and loads a new picture", async () => {
    jest
      .spyOn(authApi, "verifyCaptcha")
      .mockRejectedValue(new ApiError(400, "Не совпало", { code: "captcha_invalid" }));
    const onToken = await renderReady();
    a11yAction("increment");
    a11yAction("activate");

    await screen.findByText(t.auth.captcha.invalid);
    await waitFor(() => expect(authApi.captcha).toHaveBeenCalledTimes(2), { timeout: 3000 });
    await screen.findByText(t.auth.captcha.idle);
    expect(onToken).not.toHaveBeenCalledWith(expect.stringMatching(/.+/));
  });

  it("counts down a lockout and ignores input meanwhile", async () => {
    jest.spyOn(authApi, "verifyCaptcha").mockRejectedValue(
      new ApiError(429, "Слишком много попыток", { code: "captcha_locked", retryAfter: 90 }),
    );
    await renderReady();
    a11yAction("increment");
    a11yAction("activate");

    const locked = t.auth.captcha.locked(90);
    await screen.findByText(locked);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(locked);

    fireEvent.press(screen.getByTestId("captcha-slider-refresh"));
    a11yAction("activate");
    expect(authApi.captcha).toHaveBeenCalledTimes(1);
    expect(authApi.verifyCaptcha).toHaveBeenCalledTimes(1);
  });

  it("offers a retry when the service is unavailable", async () => {
    jest
      .spyOn(authApi, "captcha")
      .mockRejectedValueOnce(new ApiError(503, "Service Unavailable", null));
    render(<CaptchaSlider onToken={jest.fn()} />);

    await screen.findByText(t.auth.captcha.failed);
    fireEvent.press(screen.getByTestId("captcha-slider-refresh"));
    await screen.findByText(t.auth.captcha.idle);
    expect(authApi.captcha).toHaveBeenCalledTimes(2);
  });

  it("reloads silently when the challenge has expired on the server", async () => {
    jest
      .spyOn(authApi, "verifyCaptcha")
      .mockRejectedValue(new ApiError(400, "Проверка устарела", { code: "captcha_expired" }));
    await renderReady();
    a11yAction("increment");
    a11yAction("activate");

    await waitFor(() => expect(authApi.captcha).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(t.auth.captcha.invalid)).toBeNull();
  });
});
