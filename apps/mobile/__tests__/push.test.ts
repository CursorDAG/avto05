import { describe, expect, it, jest, beforeEach } from "@jest/globals";

jest.mock("expo-device", () => ({ isDevice: true }), { virtual: true });
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { extra: { eas: { projectId: "proj-1" } } } },
  expoConfig: { extra: { eas: { projectId: "proj-1" } } },
}));

const mockSetNotificationHandler = jest.fn();
const mockSetNotificationChannelAsync = jest.fn(async () => undefined);
const mockGetPermissionsAsync = jest.fn();
const mockRequestPermissionsAsync = jest.fn();
const mockGetExpoPushTokenAsync = jest.fn();
const mockAddNotificationResponseReceivedListener = jest.fn();

jest.mock(
  "expo-notifications",
  () => ({
    setNotificationHandler: (h: unknown) => mockSetNotificationHandler(h),
    setNotificationChannelAsync: (...args: unknown[]) =>
      mockSetNotificationChannelAsync(...(args as [])),
    getPermissionsAsync: () => mockGetPermissionsAsync(),
    requestPermissionsAsync: () => mockRequestPermissionsAsync(),
    getExpoPushTokenAsync: (opts?: unknown) => mockGetExpoPushTokenAsync(opts),
    addNotificationResponseReceivedListener: (cb: unknown) =>
      mockAddNotificationResponseReceivedListener(cb),
    AndroidImportance: { DEFAULT: 3 },
  }),
  { virtual: true },
);

jest.mock("react-native", () => ({ Platform: { OS: "android" } }));

import { registerForPush, setupNotificationHandler, subscribeToNotificationResponse } from "../lib/push";

describe("push module", () => {
  beforeEach(() => {
    mockSetNotificationHandler.mockClear();
    mockSetNotificationChannelAsync.mockClear();
    mockGetPermissionsAsync.mockReset();
    mockRequestPermissionsAsync.mockReset();
    mockGetExpoPushTokenAsync.mockReset();
    mockAddNotificationResponseReceivedListener.mockReset();
  });

  it("setupNotificationHandler installs handler exactly once", () => {
    setupNotificationHandler();
    setupNotificationHandler();
    expect(mockSetNotificationHandler).toHaveBeenCalledTimes(1);
  });

  it("registerForPush returns token when permission granted", async () => {
    mockGetPermissionsAsync.mockResolvedValue({ status: "granted" } as never);
    mockGetExpoPushTokenAsync.mockResolvedValue({ data: "ExponentPushToken[abc]" } as never);

    const token = await registerForPush();

    expect(token).toBe("ExponentPushToken[abc]");
    expect(mockSetNotificationChannelAsync).toHaveBeenCalledWith(
      "default",
      expect.objectContaining({ name: "default" }),
    );
    expect(mockGetExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: "proj-1" });
  });

  it("registerForPush requests permission when undetermined", async () => {
    mockGetPermissionsAsync.mockResolvedValue({ status: "undetermined" } as never);
    mockRequestPermissionsAsync.mockResolvedValue({ status: "granted" } as never);
    mockGetExpoPushTokenAsync.mockResolvedValue({ data: "tok" } as never);

    const token = await registerForPush();

    expect(mockRequestPermissionsAsync).toHaveBeenCalled();
    expect(token).toBe("tok");
  });

  it("registerForPush returns null when permission denied", async () => {
    mockGetPermissionsAsync.mockResolvedValue({ status: "denied" } as never);

    const token = await registerForPush();

    expect(token).toBeNull();
    expect(mockGetExpoPushTokenAsync).not.toHaveBeenCalled();
  });

  it("subscribeToNotificationResponse forwards data and returns unsubscribe", () => {
    const remove = jest.fn();
    let captured: ((r: unknown) => void) | null = null;
    mockAddNotificationResponseReceivedListener.mockImplementation(((cb: (r: unknown) => void) => {
      captured = cb;
      return { remove } as never;
    }) as never);

    const cb = jest.fn();
    const unsubscribe = subscribeToNotificationResponse(cb);
    (captured as unknown as (r: unknown) => void)({
      notification: { request: { content: { data: { url: "/x" } } } },
    });
    expect(cb).toHaveBeenCalledWith({ url: "/x" });

    unsubscribe();
    expect(remove).toHaveBeenCalled();
  });
});
