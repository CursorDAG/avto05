import type { FastifyReply, FastifyRequest } from 'fastify';

import type { AppEnv } from '../../config/env.js';

export const REFRESH_COOKIE_NAME = 'avto05_rt';
export const REFRESH_COOKIE_PATH = '/';

function ttlToSeconds(ttl: string): number {
  const match = /^(\d+)(s|m|h|d)$/.exec(ttl);
  if (!match) return 0;
  const n = Number(match[1]);
  switch (match[2]) {
    case 's':
      return n;
    case 'm':
      return n * 60;
    case 'h':
      return n * 60 * 60;
    case 'd':
      return n * 60 * 60 * 24;
    default:
      return 0;
  }
}

export interface CookieOptions {
  path: string;
  httpOnly: true;
  secure: boolean;
  sameSite: 'lax';
  maxAge: number;
}

export function refreshCookieOptions(env: AppEnv): CookieOptions {
  return {
    path: REFRESH_COOKIE_PATH,
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: ttlToSeconds(env.JWT_REFRESH_TTL),
  };
}

export function setRefreshCookie(reply: FastifyReply, env: AppEnv, value: string): void {
  reply.setCookie(REFRESH_COOKIE_NAME, value, refreshCookieOptions(env));
}

export function clearRefreshCookie(reply: FastifyReply, env: AppEnv): void {
  reply.setCookie(REFRESH_COOKIE_NAME, '', {
    ...refreshCookieOptions(env),
    maxAge: 0,
  });
}

export function readRefreshCookie(req: FastifyRequest): string | undefined {
  const cookies = (req as unknown as { cookies?: Record<string, string | undefined> }).cookies;
  return cookies?.[REFRESH_COOKIE_NAME];
}

const WEB_FETCH_SITES = new Set(['same-origin', 'same-site', 'cross-site']);

export function isWebClient(req: FastifyRequest, allowedOrigins: readonly string[]): boolean {
  const hint = (req.headers['x-client'] as string | undefined)?.toLowerCase();
  if (hint === 'web') return true;
  if (hint === 'mobile' || hint === 'bot') return false;

  const origin = (req.headers.origin as string | undefined)?.toLowerCase();
  if (origin) {
    const normalised = origin.replace(/\/$/, '');
    if (allowedOrigins.includes(normalised)) return true;
    return false;
  }

  // Старые браузеры могут не присылать Origin/Sec-Fetch-Site. Используем как
  // backup-сигнал ТОЛЬКО когда Origin не задан вовсе (иначе Origin — приоритет).
  const fetchSite = (req.headers['sec-fetch-site'] as string | undefined)?.toLowerCase();
  if (fetchSite && WEB_FETCH_SITES.has(fetchSite)) return true;

  return false;
}
