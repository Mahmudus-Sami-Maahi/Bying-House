import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_HOME, clearSessionCookie, currentAdminOrNull, LOGIN_PATH } from "@/lib/admin/session";

/*
 * Reached when a page finds that the session cookie is no longer valid (the
 * API answered 401: idle timeout, absolute expiry, revoked, or the account was
 * deactivated). Pages cannot delete cookies while rendering; this handler can.
 *
 * The cookie is removed only after the API has confirmed it is invalid, so a
 * link to this URL cannot be used to sign an admin out.
 */
export async function GET(request: NextRequest) {
  const admin = await currentAdminOrNull();
  if (admin) return NextResponse.redirect(new URL(ADMIN_HOME, request.url));

  await clearSessionCookie();
  const login = new URL(LOGIN_PATH, request.url);
  login.searchParams.set("expired", "1");
  const next = request.nextUrl.searchParams.get("next");
  if (next) login.searchParams.set("next", next);
  return NextResponse.redirect(login);
}
