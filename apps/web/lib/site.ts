/*
 * Build-time defaults for the website. Everything editable (contacts,
 * address, hours, WhatsApp, the managing director, page texts and SEO) lives
 * in the CMS and is read through lib/content/loaders.ts. What remains here is
 * needed before any API call: the canonical URL, and the name and
 * description used as default metadata and in the web app manifest.
 */
export const site = {
  name: "MetaMax Fashions",
  shortName: "MetaMax",
  description:
    "MetaMax Fashions is a Dhaka-based garments buying house delivering apparel sourcing, product development, production management and quality assurance for international brands, retailers and importers.",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.metamaxfashions.com").replace(/\/$/, ""),
} as const;

export function absoluteUrl(path = "/") {
  return `${site.url}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * Image URL for next/image. Accepts a full URL (from the CMS media library)
 * or a bare Unsplash photo id. Unsplash URLs get the requested width.
 */
export function photo(idOrUrl: string, width = 1600) {
  if (/^https?:\/\//.test(idOrUrl)) {
    const url = new URL(idOrUrl);
    if (url.hostname === "images.unsplash.com") url.searchParams.set("w", String(width));
    return url.toString();
  }
  if (idOrUrl.startsWith("/")) return idOrUrl;
  return `https://images.unsplash.com/photo-${idOrUrl}?auto=format&fit=crop&w=${width}&q=80`;
}
