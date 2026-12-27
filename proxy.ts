import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isLocale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from "@/lib/i18n";

// "/auth/callback" is included so the OAuth code-exchange request (proxy.ts runs before
// its Route Handler, at a point where no session exists yet) isn't redirected to /login
// before it gets a chance to run (app/auth/callback/route.ts).
const AUTH_ROUTES = ["/login", "/signup", "/auth/callback"];
// Open to everyone: a password email must also work, and be asked for again, in a browser that is signed in.
const OPEN_ROUTES = ["/forgot-password", "/reset-password"];
// Texts that anyone may read. The app opens them with ?lang=, because it has its own language setting.
const INFO_ROUTES = ["/privacy", "/support"];
const MCP_PATH = "/api/mcp";

/**
 * Refreshes the Supabase session cookie when needed and redirects based on
 * auth state: signed-out users are sent to /login (except on the auth routes
 * themselves), signed-in users are bounced away from those.
 */
export async function proxy(request: NextRequest) {
  // The MCP endpoint authenticates with its own bearer token (app/api/mcp/route.ts), not a browser
  // session, so it must skip the sign-in redirect and the cookie refresh. Exact path only: a
  // look-alike such as /api/mcp/x or /api/mcpx still goes through the normal checks. This is not
  // in AUTH_ROUTES because that list also bounces signed-in users away.
  if (request.nextUrl.pathname === MCP_PATH) {
    return NextResponse.next({ request });
  }

  if (INFO_ROUTES.includes(request.nextUrl.pathname)) {
    const lang = request.nextUrl.searchParams.get("lang");
    if (!isLocale(lang)) return NextResponse.next({ request });
    const url = request.nextUrl.clone();
    url.searchParams.delete("lang");
    const answer = NextResponse.redirect(url);
    answer.cookies.set(LOCALE_COOKIE, lang, { path: "/", maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: "lax" });
    return answer;
  }

  const isAuthRoute = AUTH_ROUTES.includes(request.nextUrl.pathname);
  const needsSession = !isAuthRoute && !OPEN_ROUTES.includes(request.nextUrl.pathname);
  let response = NextResponse.next({ request });

  let userId: string | null;
  try {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            for (const { name, value } of cookiesToSet) {
              request.cookies.set(name, value);
            }
            response = NextResponse.next({ request });
            for (const { name, value, options } of cookiesToSet) {
              response.cookies.set(name, value, options);
            }
          },
        },
      },
    );

    // getClaims() verifies the access token's signature locally against the project's
    // cached JWKS (asymmetric signing keys) instead of a Supabase Auth round-trip like
    // getUser(), which cost ~250ms+ on every page request and RSC fetch. It still
    // refreshes an expired token via the refresh token (and stages the new cookies via
    // setAll above), so sessions keep rolling. Trade-off: a session revoked server-side
    // stays valid here until its access token expires - RLS remains the real boundary.
    const { data } = await supabase.auth.getClaims();
    userId = data?.claims.sub ?? null;
  } catch (error) {
    // getClaims() normally resolves an invalid/expired session to { data: null } rather
    // than throwing, but a corrupted or oddly-shaped session cookie (e.g. after a long
    // idle period forces the first refresh in a while) can make the underlying cookie
    // parsing throw instead. Without this, that throw reaches the page's Server
    // Component render uncaught and Next.js shows a generic, unhelpful error screen
    // (minified React error #441) instead of just sending the user to sign in again.
    console.error("proxy: failed to resolve auth session", error);

    if (!needsSession) {
      // Already headed to /login (or mid OAuth callback) - let it proceed as signed-out
      // rather than redirect-looping.
      return NextResponse.next({ request });
    }

    const url = request.nextUrl.clone();
    url.pathname = "/login";
    const redirectResponse = NextResponse.redirect(url);
    // Clear every Supabase auth cookie (including chunked "sb-...-auth-token.0/.1/..."
    // pieces) so the corrupted session can't keep tripping this same throw on every
    // subsequent request, including the very next one to /login.
    for (const cookie of request.cookies.getAll()) {
      if (cookie.name.startsWith("sb-")) {
        redirectResponse.cookies.delete(cookie.name);
      }
    }
    return redirectResponse;
  }

  if (!userId && needsSession) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (userId && isAuthRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  // Forward the id of the user this middleware already verified (getClaims()) so
  // protected pages can trust it instead of paying for a second getUser() round-trip
  // Safe to trust: this header is set here, on the
  // request, after JWT verification - a client-sent "x-user-id" can never survive since
  // this construction always overwrites the header set. Not a new auth boundary - RLS
  // still enforces all actual data access regardless of this header's value.
  if (userId) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-user-id", userId);
    // Rebuilding the response for the new request headers would otherwise drop any
    // refreshed session cookies setAll() already staged on `response` above - carry
    // them over explicitly so a token refresh on this request still sticks.
    const pendingCookies = response.cookies.getAll();
    response = NextResponse.next({ request: { headers: requestHeaders } });
    for (const cookie of pendingCookies) {
      response.cookies.set(cookie);
    }
  }

  return response;
}

export const config = {
  // Excludes any path with a file extension (favicon.ico, logo.png, and any
  // other static asset under public/), not just the one file we happened to
  // have when this was first written - a request for a public asset should
  // never get redirected to /login just because the visitor isn't signed in.
  matcher: ["/((?!_next/static|_next/image|.*\\..*).*)"],
};
