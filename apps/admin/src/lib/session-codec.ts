import type { UserRole } from '@avto05/types';

// Общий формат admin-session cookie для Node (route handlers, RSC) и Edge
// (middleware). Без Buffer и next/headers, чтобы модуль грузился в обоих рантаймах.

export interface AdminSession {
  userId: string;
  email: string;
  role: UserRole;
  issuedAt: number;
  // [phase-2.5 #2] JWT-мост: tokens живут в этой же cookie. После 401 на API
  // — apiFetch триггерит refresh и пере-сохраняет session через writeSession.
  accessToken: string;
  refreshToken: string;
  // ms-эпоха истечения accessToken; используется apiFetch для proactive refresh.
  accessTokenExpiresAt: number;
}

export const ADMIN_ALLOWED_ROLES: ReadonlyArray<UserRole> = ['MODERATOR', 'ADMIN', 'SUPERADMIN'];

export const SESSION_MAX_AGE_SEC = 60 * 60 * 8;

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE_SEC,
  };
}

export function encodeSession(session: AdminSession): string {
  const bytes = new TextEncoder().encode(JSON.stringify(session));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSession(raw: string | undefined): AdminSession | null {
  if (!raw) return null;
  try {
    const base64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '='));
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as AdminSession;
    if (!ADMIN_ALLOWED_ROLES.includes(parsed.role)) return null;
    return parsed;
  } catch {
    return null;
  }
}
