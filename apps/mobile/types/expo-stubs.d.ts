// Заглушки типов для пакетов, добавленных в package.json в рамках S4-mobile-notifications.
// Реальные типы появятся после `pnpm install` (трек cross-cutting долг).
declare module "expo-notifications" {
  export const AndroidImportance: { DEFAULT: number; HIGH: number; LOW: number; MIN: number; MAX: number; NONE: number; UNSPECIFIED: number };
  export type PermissionStatus = "granted" | "denied" | "undetermined";
  export interface PermissionResponse { status: PermissionStatus }
  export interface ExpoPushToken { data: string; type: "expo" }
  export interface NotificationChannelInput {
    name: string;
    importance: number;
    lightColor?: string;
    sound?: string | null;
  }
  export interface NotificationBehavior {
    shouldShowAlert: boolean;
    shouldPlaySound: boolean;
    shouldSetBadge: boolean;
    shouldShowBanner?: boolean;
    shouldShowList?: boolean;
  }
  export interface NotificationHandler {
    handleNotification: (notification: unknown) => Promise<NotificationBehavior>;
  }
  export interface NotificationContent { data?: Record<string, unknown> | null }
  export interface NotificationRequest { content: NotificationContent }
  export interface Notification { request: NotificationRequest }
  export interface NotificationResponse { notification: Notification }
  export interface Subscription { remove(): void }

  export function setNotificationHandler(handler: NotificationHandler | null): void;
  export function setNotificationChannelAsync(
    channelId: string,
    input: NotificationChannelInput,
  ): Promise<unknown>;
  export function getPermissionsAsync(): Promise<PermissionResponse>;
  export function requestPermissionsAsync(): Promise<PermissionResponse>;
  export function getExpoPushTokenAsync(opts?: { projectId?: string }): Promise<ExpoPushToken>;
  export function addNotificationResponseReceivedListener(
    cb: (response: NotificationResponse) => void,
  ): Subscription;
}

declare module "expo-device" {
  export const isDevice: boolean;
}

declare module "expo-application" {
  export const nativeApplicationVersion: string | null;
}

declare module "@sentry/react-native" {
  import type { ComponentType } from "react";
  export interface SentryInitOptions {
    dsn: string;
    enableInExpoDevelopment?: boolean;
    debug?: boolean;
    tracesSampleRate?: number;
  }
  export function init(options: SentryInitOptions): void;
  export function captureException(error: unknown): void;
  export function wrap<P extends object>(App: ComponentType<P>): ComponentType<P>;
}
