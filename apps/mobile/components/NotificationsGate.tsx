import type { ReactNode } from "react";

import { usePushRegistration } from "../lib/hooks/usePushRegistration";

export function NotificationsGate({ children }: { children: ReactNode }) {
  usePushRegistration();
  return <>{children}</>;
}
