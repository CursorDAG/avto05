import type { FastifyInstance } from 'fastify';

export interface HttpResponse<T = unknown> {
  status: number;
  body: T;
  headers: Record<string, string | string[] | number | undefined>;
  cookies: { name: string; value: string }[];
}

interface RequestOpts {
  body?: unknown;
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
  query?: Record<string, string>;
}

function buildCookieHeader(cookies?: Record<string, string>): string | undefined {
  if (!cookies || Object.keys(cookies).length === 0) return undefined;
  return Object.entries(cookies)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('; ');
}

function parseCookies(setCookie: string | string[] | undefined): { name: string; value: string }[] {
  if (!setCookie) return [];
  const arr = Array.isArray(setCookie) ? setCookie : [setCookie];
  return arr.map((line) => {
    const [pair] = line.split(';');
    const [name, value] = pair!.split('=');
    return { name: name!.trim(), value: decodeURIComponent(value ?? '') };
  });
}

export async function http<T = unknown>(
  fastify: FastifyInstance,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  opts: RequestOpts = {},
): Promise<HttpResponse<T>> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'user-agent': 'integration-test/1.0',
    ...opts.headers,
  };
  const cookieHeader = buildCookieHeader(opts.cookies);
  if (cookieHeader) headers.cookie = cookieHeader;

  const res = await fastify.inject({
    method,
    url: path,
    headers,
    payload: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    query: opts.query,
  });

  let body: T;
  try {
    body = res.body ? (JSON.parse(res.body) as T) : (undefined as T);
  } catch {
    body = res.body as unknown as T;
  }

  return {
    status: res.statusCode,
    body,
    headers: res.headers,
    cookies: parseCookies(res.headers['set-cookie'] as string | string[] | undefined),
  };
}

export function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` };
}
