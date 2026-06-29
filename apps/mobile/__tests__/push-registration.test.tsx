import { describe, expect, it, jest, beforeEach } from "@jest/globals";
import { render, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";

const sessionState = { user: null as null | { id: string } };

jest.mock("../lib/session", () => ({
  useSession: () => sessionState,
}));

jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      store.delete(key);
    }),
    __reset: () => store.clear(),
  };
});

jest.mock("expo-constants", () => ({
  default: { expoConfig: { extra: { eas: { projectId: "p" } }, version: "9.9.9" } },
}));

jest.mock("expo-application", () => ({ nativeApplicationVersion: "9.9.9" }), { virtual: true });

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));

const mockRegisterForPush = jest.fn<() => Promise<string | null>>();
const mockSubscribeToNotificationResponse = jest.fn<(cb: unknown) => () => void>(
  () => () => undefined,
);
const mockSetupNotificationHandler = jest.fn<() => void>();
jest.mock("../lib/push", () => ({
  registerForPush: () => mockRegisterForPush(),
  subscribeToNotificationResponse: (cb: unknown) => mockSubscribeToNotificationResponse(cb),
  setupNotificationHandler: () => mockSetupNotificationHandler(),
}));

import * as SecureStore from "expo-secure-store";

import { devicesApi } from "../lib/api/devices";
import { usePushRegistration } from "../lib/hooks/usePushRegistration";

function Probe() {
  usePushRegistration();
  return <Text testID="probe">ok</Text>;
}

describe("usePushRegistration", () => {
  let registerSpy: jest.SpiedFunction<typeof devicesApi.register>;
  let unregisterSpy: jest.SpiedFunction<typeof devicesApi.unregister>;

  beforeEach(() => {
    sessionState.user = null;
    mockRegisterForPush.mockReset();
    (SecureStore as unknown as { __reset: () => void }).__reset();
    registerSpy = jest.spyOn(devicesApi, "register");
    unregisterSpy = jest.spyOn(devicesApi, "unregister");
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("registers device when session has user and no prior flag", async () => {
    sessionState.user = { id: "u-1" };
    mockRegisterForPush.mockResolvedValue("ExponentPushToken[a]");
    registerSpy.mockResolvedValue({
      id: "dev-1",
      platform: "IOS",
      appVersion: "9.9.9",
      lastSeen: "2026-05-03T00:00:00Z",
      createdAt: "2026-05-03T00:00:00Z",
    } as never);

    render(<Probe />);

    await waitFor(() =>
      expect(registerSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          token: "ExponentPushToken[a]",
          appVersion: "9.9.9",
          platform: expect.stringMatching(/^(IOS|ANDROID|WEB)$/),
        }),
      ),
    );
    await waitFor(async () => {
      expect(await SecureStore.getItemAsync("avto05.deviceId")).toBe("dev-1");
      expect(await SecureStore.getItemAsync("avto05.pushRegistered")).toBe("1");
    });
  });

  it("skips registration when push token is null (denied / simulator)", async () => {
    sessionState.user = { id: "u-2" };
    mockRegisterForPush.mockResolvedValue(null);

    render(<Probe />);

    await waitFor(() => expect(mockRegisterForPush).toHaveBeenCalled());
    expect(registerSpy).not.toHaveBeenCalled();
  });

  it("calls unregister when session has no user and deviceId stored", async () => {
    await SecureStore.setItemAsync("avto05.deviceId", "dev-old");
    await SecureStore.setItemAsync("avto05.pushRegistered", "1");
    unregisterSpy.mockResolvedValue(undefined as never);

    render(<Probe />);

    await waitFor(() => expect(unregisterSpy).toHaveBeenCalledWith("dev-old"));
    await waitFor(async () => {
      expect(await SecureStore.getItemAsync("avto05.deviceId")).toBeNull();
      expect(await SecureStore.getItemAsync("avto05.pushRegistered")).toBeNull();
    });
  });

  it("does not re-register when flag already set", async () => {
    sessionState.user = { id: "u-3" };
    await SecureStore.setItemAsync("avto05.pushRegistered", "1");

    render(<Probe />);

    await waitFor(() => expect(mockSetupNotificationHandler).toHaveBeenCalled());
    expect(mockRegisterForPush).not.toHaveBeenCalled();
    expect(registerSpy).not.toHaveBeenCalled();
  });
});
