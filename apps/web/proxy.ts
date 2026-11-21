import { NextResponse, type NextRequest } from "next/server";

/*
 * Optimistic admin redirects (design §8.2 "Route protection").
 * This only checks whether the session cookie EXISTS, to spare visitors a
 * flash of the panel or the login page. Every admin page and Server Action
 * still verifies the session with the API, which is the real protection.
 */

const LOGIN_PATH = "/admin/login";
const SESSION_EXPIRED_PATH = "/admin/session-expired";

function cookieName(request: NextRequest): string {
  if (process.env.ADMIN_COOKIE_NAME) return process.env.ADMIN_COOKIE_NAME;
  const secure =
    process.env.NODE_ENV === "production" ||
    (process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https://") ||
    request.nextUrl.protocol === "https:";
  return secure ? "__Host-mmf_admin" : "mmf_admin";
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = request.cookies.has(cookieName(request));

  // Clears a cookie the API no longer accepts; must run whether or not a cookie is present.
  if (pathname === SESSION_EXPIRED_PATH) return NextResponse.next();

  if (pathname === LOGIN_PATH) {
    // `expired=1` means the cookie was just found invalid: show the form, never bounce back.
    if (hasSession && request.nextUrl.searchParams.get("expired") !== "1") {
      // Only panel paths are valid targets (no open redirect).
      const next = request.nextUrl.searchParams.get("next") ?? "";
      const target = /^\/admin(\/[^/\\]|\?|$)/.test(next) && !next.startsWith(LOGIN_PATH) ? next : "/admin";
      return NextResponse.redirect(new URL(target, request.url));
    }
    return NextResponse.next();
  }

  if (!hasSession) {
    const login = new URL(LOGIN_PATH, request.url);
    login.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
