import type { LoginDto, UserDto } from "@avto05/types";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { authApi } from "./api/auth";
import { clearTokens, getAccessToken, saveTokens } from "./auth";

export type SessionState = {
  isReady: boolean;
  isAuthenticated: boolean;
  user: UserDto | null;
  login: (credentials: LoginDto) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
};

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDto | null>(null);
  const [isReady, setIsReady] = useState(false);

  const refreshMe = useCallback(async () => {
    try {
      const me = await authApi.me();
      setUser(me);
    } catch {
      setUser(null);
      await clearTokens();
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = await getAccessToken();
      if (!cancelled && token) {
        await refreshMe();
      }
      if (!cancelled) setIsReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshMe]);

  const login = useCallback(async (credentials: LoginDto) => {
    const result = await authApi.login(credentials);
    await saveTokens({ accessToken: result.accessToken, refreshToken: result.refreshToken });
    setUser(result.user);
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => undefined);
    await clearTokens();
    setUser(null);
  }, []);

  const value = useMemo<SessionState>(
    () => ({
      isReady,
      isAuthenticated: user !== null,
      user,
      login,
      logout,
      refreshMe,
    }),
    [isReady, user, login, logout, refreshMe],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error("useSession must be used inside SessionProvider");
  }
  return ctx;
}
