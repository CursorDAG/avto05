import type { UserRole } from '@avto05/types';

import { serverEnv } from './env';

// Формат admin-session cookie: `<base64url(JSON)>.<base64url(HMAC-SHA256)>`.
// Раньше это был неподписанный base64-JSON: роль в UI можно было подделать,
// поменяв cookie в браузере. Секрет — ADMIN_SESSION_SECRET (≥32 байт).
// Web Crypto вместо node:crypto — модуль грузится и в Edge (middleware).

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

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '='));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function sign(payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(serverEnv().ADMIN_SESSION_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return toBase64Url(new Uint8Array(signature));
}

// Сравнение подписей без раннего выхода — чтобы не утекала длина совпадения.
function equalSignatures(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function encodeSession(session: AdminSession): Promise<string> {
  const payload = toBase64Url(encoder.encode(JSON.stringify(session)));
  return `${payload}.${await sign(payload)}`;
}

export async function decodeSession(raw: string | undefined): Promise<AdminSession | null> {
  if (!raw) return null;
  const dot = raw.lastIndexOf('.');
  if (dot <= 0) return null;

  const payload = raw.slice(0, dot);
  const signature = raw.slice(dot + 1);
  const expected = await sign(payload);
  if (!equalSignatures(signature, expected)) return null;

  try {
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as AdminSession;
    if (!ADMIN_ALLOWED_ROLES.includes(parsed.role)) return null;
    if (!parsed.accessToken || !parsed.refreshToken) return null;
    return parsed;
  } catch {
    return null;
  }
}
