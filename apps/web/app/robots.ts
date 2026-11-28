import type { MetadataRoute } from "next";
import { getSeoContext } from "@/lib/content/loaders";
import { absoluteUrl, site } from "@/lib/site";

/**
 * robots.txt from Admin → SEO → Search engines: everything but the admin panel and the internal
 * routes, or nothing at all while "Let search engines list this website" is off.
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const seo = await getSeoContext();
  if (!seo.allowIndexing) return { rules: [{ userAgent: "*", disallow: "/" }] };
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api/"] }],
    sitemap: absoluteUrl("/sitemap.xml"),
    host: site.url,
  };
}
