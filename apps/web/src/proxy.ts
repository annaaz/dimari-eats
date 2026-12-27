import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, safeRedirectPath, verifySessionToken } from '@/lib/auth';

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const session = verifySessionToken(request.cookies.get(AUTH_COOKIE_NAME)?.value);

  if (pathname === '/login') {
    if (!session) return NextResponse.next();
    return NextResponse.redirect(new URL(safeRedirectPath(request.nextUrl.searchParams.get('next')), request.url));
  }

  if (session) return NextResponse.next();

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = '/login';
  loginUrl.search = '';
  loginUrl.searchParams.set('next', `${pathname}${search}`);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ['/((?!_next/|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
};
