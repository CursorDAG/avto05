import type { UserRole } from '@avto05/types';
import { cookies } from 'next/headers';


import { serverEnv } from './env';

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

const ALLOWED_ROLES: ReadonlyArray<UserRole> = ['MODERATOR', 'ADMIN', 'SUPERADMIN'];

export async function readSession(): Promise<AdminSession | null> {
  const env = serverEnv();
  const store = await cookies();
  const raw = store.get(env.ADMIN_SESSION_COOKIE)?.value;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as AdminSession;
    if (!ALLOWED_ROLES.includes(parsed.role)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function requireSession(): Promise<AdminSession> {
  const session = await readSession();
  if (!session) {
    throw new SessionRequiredError();
  }
  return session;
}

export class SessionRequiredError extends Error {
  constructor() {
    super('admin session required');
    this.name = 'SessionRequiredError';
  }
}

export async function writeSession(session: AdminSession) {
  const env = serverEnv();
  const store = await cookies();
  const value = Buffer.from(JSON.stringify(session), 'utf8').toString('base64url');
  store.set(env.ADMIN_SESSION_COOKIE, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 8,
  });
}

export async function clearSession() {
  const env = serverEnv();
  const store = await cookies();
  store.delete(env.ADMIN_SESSION_COOKIE);
}

export const adminAllowedRoles = ALLOWED_ROLES;
