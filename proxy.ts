// Next 16's name for middleware. Gates every route except /signin, /api/auth/*
// and static files. Built from the edge-safe config only.
import NextAuth from 'next-auth';
import { NextResponse } from 'next/server';
import { authConfig, SIGN_IN_PATH } from '@/auth.config';

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  if (req.auth?.user) return NextResponse.next();

  const { pathname, search, origin } = req.nextUrl;
  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  }
  const url = new URL(SIGN_IN_PATH, origin);
  if (pathname !== '/') url.searchParams.set('callbackUrl', `${pathname}${search}`);
  return NextResponse.redirect(url);
});

export const config = {
  matcher: [
    '/((?!signin$|api/auth/|_next/static|_next/image|favicon\\.ico$|robots\\.txt$|.*\\.png$|.*\\.svg$|.*\\.ico$|.*\\.jpg$|.*\\.webp$).*)',
  ],
};
