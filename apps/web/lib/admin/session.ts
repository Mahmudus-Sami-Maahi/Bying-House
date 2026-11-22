import "server-only";
import { cacheLife } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { api } from "@/lib/api/client";
import { serverEnv } from "@/lib/env";
import { openSiteBlocksSection } from "./site-block-sections";

/*
 * Admin session on the Next.js side (design §8).
 * The API issues an opaque token; Next.js keeps it in an HttpOnly cookie and
 * sends it to the API as a Bearer token. The browser never sees the token and
 * the API never reads cookies.
 */

export interface CurrentAdmin {
  id: string;
  email: string;
  name: string;
  role: { key: string; name: string };
  permissions: string[];
}

export const PERMISSIONS = {
  usersManage: "users.manage",
  settingsManage: "settings.manage",
  contentWrite: "content.write",
  contentPublish: "content.publish",
  catalogWrite: "catalog.write",
  mediaWrite: "media.write",
  inquiriesRead: "inquiries.read",
  inquiriesManage: "inquiries.manage",
  auditRead: "audit.read",
} as const;

export const LOGIN_PATH = "/admin/login";
export const ADMIN_HOME = "/admin";
export { SESSION_EXPIRED_PATH } from "@/lib/api/client";

/** The raw session token from the cookie, or undefined. */
export async function sessionToken(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(serverEnv().adminCookieName)?.value || undefined;
}

/** Writes the session cookie after a successful sign-in (Server Actions only). */
export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  const env = serverEnv();
  const store = await cookies();
  store.set(env.adminCookieName, token, {
    httpOnly: true,
    secure: env.secureCookies,
    sameSite: "strict",
    path: "/",
    expires: expiresAt,
  });
}

/**
 * Removes the session cookie. The removal repeats the cookie's attributes: browsers ignore a
 * `Set-Cookie` for a `__Host-` name without `Secure` (Phase 12), so `cookies().delete(name)` alone
 * would leave the session in the browser after logout.
 */
export async function clearSessionCookie(): Promise<void> {
  const env = serverEnv();
  const store = await cookies();
  store.set(env.adminCookieName, "", { httpOnly: true, secure: env.secureCookies, sameSite: "strict", path: "/", maxAge: 0 });
}

/**
 * The signed-in admin for this request, or a redirect to the login page.
 * Cached privately (browser only, never on the server across requests), so
 * client-side navigations inside the panel do not re-check the session for
 * every segment. Every Server Action re-verifies with the API anyway.
 */
export async function requireAdmin(): Promise<CurrentAdmin> {
  "use cache: private";
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });

  const token = await sessionToken();
  if (!token) redirect(LOGIN_PATH);

  // A 401 here (cookie present but rejected) redirects to the session-expired
  // handler inside api(): pages cannot delete cookies, and sending the visitor
  // to /admin/login with the stale cookie would bounce them straight back.
  const result = await api("get", "/api/v1/admin/auth/me", { token });
  if (!result.ok) throw result.error;
  return result.data;
}

/** The admin if signed in, else null. Never redirects (used by the login page). */
export async function currentAdminOrNull(): Promise<CurrentAdmin | null> {
  const token = await sessionToken();
  if (!token) return null;
  const result = await api("get", "/api/v1/admin/auth/me", { token, allowUnauthenticated: true });
  return result.ok ? result.data : null;
}

export function can(admin: CurrentAdmin, permission: (typeof PERMISSIONS)[keyof typeof PERMISSIONS]): boolean {
  return admin.permissions.includes(permission);
}

/** Only paths inside the panel are valid "return to" targets after sign-in. */
export function safeNextPath(value: string | null | undefined): string {
  // Same rule as proxy.ts: /admin, /admin?…, or /admin/<something> (Phase 12).
  if (!value || !/^\/admin(\/[^/\\]|\?|$)/.test(value) || value.includes("\\")) return ADMIN_HOME;
  if (value === LOGIN_PATH || value.startsWith(`${LOGIN_PATH}?`)) return ADMIN_HOME;
  // A Server Action's redirect does not pass through the proxy, which handles this one for links.
  return openSiteBlocksSection(value);
}
