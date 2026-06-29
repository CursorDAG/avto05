import type { z } from "zod";
import type { DeviceDto, RegisterDeviceRequest } from "@avto05/validators";

import { apiFetch } from "../api";

export type Device = z.infer<typeof DeviceDto>;
export type RegisterDeviceBody = z.infer<typeof RegisterDeviceRequest>;

export const devicesApi = {
  register(body: RegisterDeviceBody): Promise<Device> {
    return apiFetch<Device>("POST", "/me/devices", body);
  },

  unregister(deviceId: string): Promise<void> {
    return apiFetch<void>("DELETE", `/me/devices/${encodeURIComponent(deviceId)}`);
  },

  list(): Promise<Device[]> {
    return apiFetch<Device[]>("GET", "/me/devices");
  },
};
