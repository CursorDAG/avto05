import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

export type ExpoPushToken = string;

let handlerInstalled = false;

export function setupNotificationHandler(): void {
  if (handlerInstalled) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
  handlerInstalled = true;
}

function resolveProjectId(): string | undefined {
  const expoConfig = Constants.expoConfig as
    | { extra?: { eas?: { projectId?: string } } }
    | null
    | undefined;
  const easConfig = (Constants as { easConfig?: { projectId?: string } }).easConfig;
  return expoConfig?.extra?.eas?.projectId ?? easConfig?.projectId;
}

export async function registerForPush(): Promise<ExpoPushToken | null> {
  if (!Device.isDevice) return null;

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "default",
      importance: Notifications.AndroidImportance.DEFAULT,
      lightColor: "#E11D48",
    });
  }

  const current = await Notifications.getPermissionsAsync();
  let status = current.status;
  if (status === "undetermined") {
    const requested = await Notifications.requestPermissionsAsync();
    status = requested.status;
  }
  if (status !== "granted") return null;

  const projectId = resolveProjectId();
  const token = await Notifications.getExpoPushTokenAsync(
    projectId ? { projectId } : undefined,
  );
  return token.data ?? null;
}

export type NotificationResponseHandler = (data: Record<string, unknown>) => void;

export function subscribeToNotificationResponse(
  cb: NotificationResponseHandler,
): () => void {
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = (response.notification.request.content.data ?? {}) as Record<string, unknown>;
    cb(data);
  });
  return () => sub.remove();
}
