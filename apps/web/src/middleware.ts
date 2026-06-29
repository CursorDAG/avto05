import { NextResponse, type NextRequest } from 'next/server';

const PROTECTED_PREFIXES = ['/me', '/messages', '/billing'];

const REFRESH_COOKIE = 'avto05_rt';

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isProtected = PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(p + '/'),
  );
  if (!isProtected) return NextResponse.next();

  if (req.cookies.has(REFRESH_COOKIE)) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  url.searchParams.set('next', pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/me', '/me/:path*', '/messages', '/messages/:path*', '/billing', '/billing/:path*'],
};
