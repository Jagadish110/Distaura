import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const FOUNDERS_HOST = /^admin\.(distaura\.com|localhost(:\d+)?)$/;
const FOUNDERS_PUBLIC_PATHS = ['/login', '/forgot-password', '/auth/'];

/**
 * Refreshes the session and rewrites into app/founders. This redirect is only a
 * convenience: pages, server actions and RLS each enforce access themselves.
 */
async function foundersProxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const target = request.nextUrl.clone();
  target.pathname = `/founders${pathname === '/' ? '/dashboard' : pathname}`;
  const rewrite = () => {
    const response = NextResponse.rewrite(target, { request });
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  };

  let response = rewrite();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = rewrite();
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && !FOUNDERS_PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
    return NextResponse.redirect(new URL('/login', `${request.nextUrl.protocol}//${host}`));
  }

  return response;
}

/**
 * Next.js middleware — runs on protected routes only.
 * 1. Protects portal routes (requires authenticated customer)
 * 2. Protects admin routes (requires admin login)
 * 3. Redirects authenticated users away from auth pages
 *
 * NOTE: We only call supabase.auth.getUser() (network round-trip) when
 * the route actually needs auth. Public site pages are NOT matched by
 * this middleware at all — see `config.matcher` below.
 */
export async function middleware(request: NextRequest) {
  const host = request.headers.get('host') ?? '';

  // The founders' portal exists only on its own host: every path there maps into
  // app/founders, and app/founders is unreachable from any other host.
  if (FOUNDERS_HOST.test(host)) return foundersProxy(request);
  if (request.nextUrl.pathname.startsWith('/founders')) {
    return new NextResponse(null, { status: 404 });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Validate session — secure server-side check (network call to Supabase).
  // Only runs on matched routes (portal, admin, auth pages).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;

  // ── Customer portal protection ───────────────────────────
  if (pathname.startsWith('/portal')) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = '/sign-in';
      url.searchParams.set('next', pathname);
      return NextResponse.redirect(url);
    }
  }

  // ── Admin panel protection ───────────────────────────────
  if (pathname.startsWith('/admin') && !pathname.startsWith('/admin/sign-in')) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = '/admin/sign-in';
      return NextResponse.redirect(url);
    }

    // Role check is done in layouts/pages (avoids extra DB query per request)
    // The DB enforces real access via RLS + AAL2 requirement
  }

  // ── Redirect authenticated users away from auth pages ────
  if (user && (pathname === '/sign-in' || pathname === '/sign-up')) {
    const url = request.nextUrl.clone();
    url.pathname = '/portal/dashboard';
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Only run middleware on routes that need auth checks:
     * - /portal/* — customer portal (must be logged in)
     * - /admin/* — admin panel (must be logged in)
     * - /sign-in, /sign-up — redirect if already logged in
     *
     * Public site pages (/, /products, /about, etc.) are intentionally
     * excluded so they incur ZERO middleware latency.
     */
    '/portal/:path*',
    '/admin/:path*',
    '/sign-in',
    '/sign-up',
    '/founders/:path*',
    // Everything on the founders' host except static files.
    {
      source: '/((?!_next/static|_next/image|.*\\.(?:png|jpg|jpeg|svg|ico|webp)$).*)',
      has: [{ type: 'header', key: 'host', value: 'admin\\.(distaura\\.com|localhost(:\\d+)?)' }],
    },
  ],
};
