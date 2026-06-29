import type { DeviceDto, RegisterDeviceDto } from '@avto05/types';

import { apiFetch } from '@/lib/api/client';
import { devicesApi } from '@/lib/api/notifications';

const DEVICE_ID_STORAGE_KEY = 'avto05:web-push:device-id';

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

export function isWebPushSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function readStoredDeviceId(): string | null {
  try {
    return localStorage.getItem(DEVICE_ID_STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeDeviceId(id: string | null): void {
  try {
    if (id) localStorage.setItem(DEVICE_ID_STORAGE_KEY, id);
    else localStorage.removeItem(DEVICE_ID_STORAGE_KEY);
  } catch {
    /* ignore quota / private mode */
  }
}

async function getRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  const reg = existing ?? (await navigator.serviceWorker.register('/sw.js', { scope: '/' }));
  await navigator.serviceWorker.ready;
  return reg;
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!isWebPushSupported()) return null;
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (!existing) return null;
  return existing.pushManager.getSubscription();
}

export async function subscribeWebPush(): Promise<{
  subscription: PushSubscription;
  device: DeviceDto;
}> {
  if (!isWebPushSupported()) throw new Error('Web Push не поддерживается этим браузером');

  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Разрешение на уведомления не получено');

  const reg = await getRegistration();

  const { key: vapidKey } = await apiFetch<{ key: string }>(
    '/notifications/web-push/public-key',
    { method: 'GET' },
  );
  if (!vapidKey) throw new Error('Web Push не настроен на сервере');

  const subscription = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(vapidKey).buffer as ArrayBuffer,
  });

  const body: RegisterDeviceDto = {
    platform: 'WEB',
    token: JSON.stringify(subscription.toJSON()),
  };
  const device = await devicesApi.register(body);
  storeDeviceId(device.id);
  return { subscription, device };
}

export async function unsubscribeWebPush(): Promise<void> {
  const subscription = await getCurrentPushSubscription();
  const deviceId = readStoredDeviceId();

  // server cleanup делаем сначала — если сеть упала, оставляем браузерную подписку
  // живой, чтобы next attempt мог её снять; но локальный device-id чистим всегда.
  let serverError: unknown = null;
  if (deviceId) {
    try {
      await devicesApi.remove(deviceId);
    } catch (err) {
      serverError = err;
    }
  }
  storeDeviceId(null);

  if (subscription) await subscription.unsubscribe();
  if (serverError) throw serverError;
}
