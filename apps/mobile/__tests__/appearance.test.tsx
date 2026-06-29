import { describe, expect, it, jest, beforeEach } from "@jest/globals";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
}));

import * as SecureStore from "expo-secure-store";
import AppearanceScreen from "../app/settings/appearance";
import { COLOR_MODE_STORAGE_KEY } from "../lib/theme";

describe("AppearanceScreen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders three options and highlights stored mode", async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce("dark" as never);

    const { findByTestId } = render(<AppearanceScreen />);

    const list = await findByTestId("appearance-list");
    expect(list).toBeTruthy();

    await waitFor(async () => {
      const darkOption = await findByTestId("appearance-option-dark");
      expect(darkOption.props.accessibilityState.selected).toBe(true);
    });
  });

  it("writes selected mode to SecureStore on tap", async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce("system" as never);

    const { findByTestId } = render(<AppearanceScreen />);

    const lightOption = await findByTestId("appearance-option-light");
    fireEvent.press(lightOption);

    await waitFor(() => {
      expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
        COLOR_MODE_STORAGE_KEY,
        "light",
      );
    });
  });

  it("tapping dark updates accessibilityState", async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce("system" as never);

    const { findByTestId } = render(<AppearanceScreen />);

    const darkOption = await findByTestId("appearance-option-dark");
    expect(darkOption.props.accessibilityState.selected).toBe(false);

    fireEvent.press(darkOption);

    await waitFor(async () => {
      const updated = await findByTestId("appearance-option-dark");
      expect(updated.props.accessibilityState.selected).toBe(true);
    });
  });
});
