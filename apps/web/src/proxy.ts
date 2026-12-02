import { type NextRequest, NextResponse } from 'next/server';

const PROTECTED = [
  '/browse',
  '/profiles',
  '/onboarding',
  '/account',
  '/admin',
  '/watch',
  '/title',
  '/category',
];

/**
 * Optimistic routing on cookie presence only. Real checks happen in the API and in each
 * page (an expired cookie is caught there and sent back to /login).
 */
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const signedIn = req.cookies.has('kb_session');

  if (!signedIn && PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    const url = new URL('/login', req.url);
    url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }
  if (signedIn && (pathname === '/' || pathname === '/login')) {
    return NextResponse.redirect(new URL('/profiles', req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|icon.svg|manifest.webmanifest|sw.js|offline|.*\\.(?:png|jpg|svg|webp|ico)$).*)',
  ],
};
