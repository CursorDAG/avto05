import type { z } from "zod";
import type {
  NotificationPreferenceDto,
  UpdateNotificationPreferenceRequest,
} from "@avto05/validators";

import { apiFetch } from "../api";

export type NotificationPreference = z.infer<typeof NotificationPreferenceDto>;
export type UpdateNotificationPreference = z.infer<typeof UpdateNotificationPreferenceRequest>;

export const notificationsApi = {
  getPreferences(): Promise<NotificationPreference> {
    return apiFetch<NotificationPreference>("GET", "/me/notification-preferences");
  },

  updatePreferences(patch: UpdateNotificationPreference): Promise<NotificationPreference> {
    return apiFetch<NotificationPreference>("PATCH", "/me/notification-preferences", patch);
  },
};
