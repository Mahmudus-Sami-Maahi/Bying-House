import { NextResponse, type NextRequest } from "next/server";
import { openSiteBlocksSection } from "@/lib/admin/site-block-sections";

/*
 * Runs before a page renders:
 *
 * 1. Admin: optimistic redirects (design §8.2 "Route protection"). Only
 *    checks whether the session cookie EXISTS, to spare visitors a flash of
 *    the panel or the login page. Every admin page and Server Action still
 *    verifies the session with the API, which is the real protection.
 *
 * 2. Public pages: real 404 status codes. Pages stream (Cache Components), so
 *    once a page has started, notFound() can only show the not-found page with
 *    a `noindex` tag, under status 200 (a "soft 404"). Unknown categories and
 *    unpublished pages are therefore detected here, before rendering, from a
 *    short-lived list of what is published, and get a true 404 (Phase 10).
 */

const LOGIN_PATH = "/admin/login";
const SESSION_EXPIRED_PATH = "/admin/session-expired";

/** Same rule as lib/env.ts (adminCookieName), so the proxy and the session agree on the name. */
function cookieName(): string {
  if (process.env.ADMIN_COOKIE_NAME) return process.env.ADMIN_COOKIE_NAME;
  const secure = process.env.NODE_ENV === "production" || (process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https://");
  return secure ? "__Host-mmf_admin" : "mmf_admin";
}

function adminProxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // Admin → Site blocks has one page per section; the bare address opens the first (Header).
  const siteBlocks = openSiteBlocksSection(`${pathname}${search}`);
  if (siteBlocks !== `${pathname}${search}`) return NextResponse.redirect(new URL(siteBlocks, request.url));
  const hasSession = request.cookies.has(cookieName());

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

// --- Published pages and categories (for real 404s) -------------------------------------

const TTL_MS = 60_000;
interface PublishedRoutes {
  pages: Set<string>;
  categories: Set<string>;
  at: number;
}
let published: PublishedRoutes | null = null;
let loading: Promise<PublishedRoutes | null> | null = null;

/** What is published, refreshed at most once a minute; null when the API cannot be reached. */
async function publishedRoutes(): Promise<PublishedRoutes | null> {
  if (published && Date.now() - published.at < TTL_MS) return published;
  loading ??= (async () => {
    try {
      const api = (process.env.API_INTERNAL_URL ?? "http://localhost:4000").replace(/\/$/, "");
      const get = async <T,>(path: string) => {
        const response = await fetch(`${api}${path}`, { cache: "no-store", signal: AbortSignal.timeout(3_000) });
        if (!response.ok) throw new Error(`${path} answered ${response.status}`);
        return ((await response.json()) as { data: T }).data;
      };
      const [pages, categories] = await Promise.all([
        get<{ path: string }[]>("/api/v1/public/pages"),
        get<{ slug: string }[]>("/api/v1/public/catalog/categories"),
      ]);
      published = { pages: new Set(pages.map((p) => p.path)), categories: new Set(categories.map((c) => c.slug)), at: Date.now() };
    } catch {
      // Fail open: the page renders normally and shows its own not-found page (with noindex) if needed.
      published = null;
    } finally {
      loading = null;
    }
    return published;
  })();
  return loading;
}

/** Serves the site's 404 page with status 404 (app/(site)/page-not-found calls notFound()). */
function notFound(request: NextRequest) {
  return NextResponse.rewrite(new URL("/page-not-found", request.url));
}

async function publicProxy(request: NextRequest) {
  const routes = await publishedRoutes();
  if (!routes) return NextResponse.next();
  const { pathname } = request.nextUrl;
  const category = /^\/products\/([^/]+)\/?$/.exec(pathname);
  if (category) return routes.categories.has(category[1]) ? NextResponse.next() : notFound(request);
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  return routes.pages.has(path) ? NextResponse.next() : notFound(request);
}

export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/admin" || request.nextUrl.pathname.startsWith("/admin/")) return adminProxy(request);
  return publicProxy(request);
}

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    // Every public page route (the CMS can unpublish any of them) and the category pages.
    "/",
    "/(about|managing-director|services|products|custom-design|manufacturing|sustainability|partnerships|contact|privacy)",
    "/products/:slug",
  ],
};
