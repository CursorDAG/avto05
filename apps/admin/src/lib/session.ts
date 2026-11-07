import { cookies } from 'next/headers';

import { serverEnv } from './env';
import {
  ADMIN_ALLOWED_ROLES,
  decodeSession,
  encodeSession,
  sessionCookieOptions,
  type AdminSession,
} from './session-codec';

export type { AdminSession } from './session-codec';

export async function readSession(): Promise<AdminSession | null> {
  const env = serverEnv();
  const store = await cookies();
  return await decodeSession(store.get(env.ADMIN_SESSION_COOKIE)?.value);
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
  store.set(env.ADMIN_SESSION_COOKIE, await encodeSession(session), sessionCookieOptions());
}

export async function clearSession() {
  const env = serverEnv();
  const store = await cookies();
  store.delete(env.ADMIN_SESSION_COOKIE);
}

export const adminAllowedRoles = ADMIN_ALLOWED_ROLES;
