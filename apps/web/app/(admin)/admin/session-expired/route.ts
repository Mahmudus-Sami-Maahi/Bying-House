import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_HOME, clearSessionCookie, LOGIN_PATH, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";

/*
 * Reached when a page finds that the session cookie is no longer valid (the
 * API answered 401: idle timeout, absolute expiry, revoked, or the account was
 * deactivated). Pages cannot delete cookies while rendering; this handler can.
 *
 * The cookie is removed only when the API confirms, with a 401, that it is
 * invalid (Phase 12):
 * - no cookie (e.g. a link from another site, which arrives without the
 *   SameSite=Strict cookie): nothing to clear, just go to the login page;
 * - the API is unavailable (5xx, network): keep the cookie, so an outage does
 *   not sign everyone out.
 * So a link to this URL cannot be used to sign an admin out.
 */
export async function GET(request: NextRequest) {
  const login = new URL(LOGIN_PATH, request.url);
  const next = request.nextUrl.searchParams.get("next");
  if (next) login.searchParams.set("next", next);

  const token = await sessionToken();
  if (!token) return NextResponse.redirect(login);

  const me = await api("get", "/api/v1/admin/auth/me", { token, allowUnauthenticated: true });
  if (me.ok) return NextResponse.redirect(new URL(ADMIN_HOME, request.url));
  if (me.error.status !== 401) return NextResponse.redirect(new URL(ADMIN_HOME, request.url));

  await clearSessionCookie();
  login.searchParams.set("expired", "1");
  return NextResponse.redirect(login);
}
