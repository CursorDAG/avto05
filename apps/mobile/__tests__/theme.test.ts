import { describe, expect, it, jest, beforeEach } from "@jest/globals";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("react-native", () => ({
  Appearance: {
    getColorScheme: jest.fn(() => "light"),
    addChangeListener: jest.fn(() => ({ remove: jest.fn() })),
  },
}));

import * as SecureStore from "expo-secure-store";
import {
  COLOR_MODE_STORAGE_KEY,
  loadStoredColorMode,
  palettes,
  resolveColorMode,
  saveColorMode,
} from "../lib/theme";

describe("theme — resolveColorMode", () => {
  it("returns override when explicit", () => {
    expect(resolveColorMode("light", "dark")).toBe("light");
    expect(resolveColorMode("dark", "light")).toBe("dark");
  });

  it("follows system when override is 'system'", () => {
    expect(resolveColorMode("system", "dark")).toBe("dark");
    expect(resolveColorMode("system", "light")).toBe("light");
    expect(resolveColorMode("system", null)).toBe("light");
  });
});

describe("theme — palettes", () => {
  it("has light and dark palettes with brand red and bg", () => {
    expect(palettes.light.brandRed).toMatch(/^#/);
    expect(palettes.dark.brandRed).toMatch(/^#/);
    expect(palettes.light.bg).not.toBe(palettes.dark.bg);
    expect(palettes.light.text).not.toBe(palettes.dark.text);
  });
});

describe("theme — SecureStore integration", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("loadStoredColorMode returns stored value when valid", async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce("dark" as never);
    await expect(loadStoredColorMode()).resolves.toBe("dark");
    expect(SecureStore.getItemAsync).toHaveBeenCalledWith(COLOR_MODE_STORAGE_KEY);
  });

  it("loadStoredColorMode falls back to 'system' on invalid value", async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce("garbage" as never);
    await expect(loadStoredColorMode()).resolves.toBe("system");
  });

  it("loadStoredColorMode falls back to 'system' on SecureStore error", async () => {
    (SecureStore.getItemAsync as jest.Mock).mockRejectedValueOnce(new Error("boom") as never);
    await expect(loadStoredColorMode()).resolves.toBe("system");
  });

  it("saveColorMode writes to SecureStore", async () => {
    await saveColorMode("dark");
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(COLOR_MODE_STORAGE_KEY, "dark");
  });
});
