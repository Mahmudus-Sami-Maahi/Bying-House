import "server-only";

/**
 * Server-side configuration for talking to the API (design §15).
 * Read lazily, at request time: `next build` must succeed without any of it.
 *
 *   API_INTERNAL_URL   where Next.js reaches the API (Docker: http://api:4000)
 *   INTERNAL_API_KEY   shared secret; lets the API trust the forwarded visitor IP
 *   ADMIN_COOKIE_NAME  session cookie name (default: __Host-mmf_admin on HTTPS)
 */
export interface ServerEnv {
  apiInternalUrl: string;
  internalApiKey: string;
  adminCookieName: string;
  secureCookies: boolean;
}

let cached: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  if (cached) return cached;

  const production = process.env.NODE_ENV === "production";
  const apiInternalUrl = (process.env.API_INTERNAL_URL ?? "http://localhost:4000").replace(/\/$/, "");
  const internalApiKey = process.env.INTERNAL_API_KEY ?? "";

  if (!/^https?:\/\//.test(apiInternalUrl)) throw new Error("API_INTERNAL_URL must be an http(s) URL");
  if (production && internalApiKey.length < 32) {
    throw new Error("INTERNAL_API_KEY must be set (at least 32 characters) in production");
  }

  // The __Host- prefix requires Secure, Path=/ and no Domain: the cookie can only
  // be set by this host over HTTPS. Plain http://localhost cannot carry it.
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const secureCookies = production || siteUrl.startsWith("https://");
  const adminCookieName = process.env.ADMIN_COOKIE_NAME ?? (secureCookies ? "__Host-mmf_admin" : "mmf_admin");

  cached = { apiInternalUrl, internalApiKey, adminCookieName, secureCookies };
  return cached;
}
