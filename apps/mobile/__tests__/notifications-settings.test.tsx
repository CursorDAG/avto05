import { describe, expect, it, jest, beforeEach } from "@jest/globals";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => "tok"),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("expo-constants", () => ({
  default: { expoConfig: { extra: { apiBaseUrl: "https://test.api/v1" } } },
}));

jest.mock("expo-router", () => ({ Stack: { Screen: () => null } }));

import { notificationsApi, type NotificationPreference } from "../lib/api/notifications";
import NotificationsSettingsScreen from "../app/settings/notifications";

const basePrefs: NotificationPreference = {
  push: true,
  email: true,
  sms: false,
  telegram: false,
  telegramChatId: null,
  channels: {},
};

describe("NotificationsSettingsScreen", () => {
  let getSpy: jest.SpiedFunction<typeof notificationsApi.getPreferences>;
  let updateSpy: jest.SpiedFunction<typeof notificationsApi.updatePreferences>;

  beforeEach(() => {
    getSpy = jest.spyOn(notificationsApi, "getPreferences");
    updateSpy = jest.spyOn(notificationsApi, "updatePreferences");
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("renders preferences and toggles update via PATCH", async () => {
    getSpy.mockResolvedValue(basePrefs);
    updateSpy.mockResolvedValue({ ...basePrefs, push: false });

    const { findByTestId } = render(<NotificationsSettingsScreen />);

    const list = await findByTestId("notif-list");
    expect(list).toBeTruthy();

    const pushToggle = await findByTestId("notif-toggle-push");
    expect(pushToggle.props.value).toBe(true);

    fireEvent(pushToggle, "valueChange", false);

    await waitFor(() => expect(updateSpy).toHaveBeenCalledWith({ push: false }));
    await waitFor(async () => {
      const node = await findByTestId("notif-toggle-push");
      expect(node.props.value).toBe(false);
    });
  });

  it("shows error block on load failure", async () => {
    getSpy.mockRejectedValue(new Error("boom"));

    const { findByTestId } = render(<NotificationsSettingsScreen />);

    const errBox = await findByTestId("notif-error");
    expect(errBox).toBeTruthy();
  });

  it("rolls back optimistic toggle if PATCH fails", async () => {
    getSpy.mockResolvedValue(basePrefs);
    updateSpy.mockRejectedValue(new Error("nope"));

    const { findByTestId } = render(<NotificationsSettingsScreen />);

    const emailToggle = await findByTestId("notif-toggle-email");
    expect(emailToggle.props.value).toBe(true);

    fireEvent(emailToggle, "valueChange", false);

    await findByTestId("notif-error");
    await waitFor(async () => {
      const node = await findByTestId("notif-toggle-email");
      expect(node.props.value).toBe(true);
    });
  });
});
