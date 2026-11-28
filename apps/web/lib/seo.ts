import type { Metadata } from "next";
import { absoluteUrl, photo } from "./site";

/** What every page's metadata needs from Admin → SEO (loaded by getSeoContext in lib/content/loaders.ts). */
export interface SeoContext {
  siteName: string;
  defaultTitle: string;
  defaultDescription: string;
  keywords: string[];
  /** URL of the default sharing image, or null. */
  defaultImage: string | null;
  /** Off: every page asks search engines not to list it (SEO → Search engines). */
  allowIndexing: boolean;
  googleVerification: string;
  bingVerification: string;
}

/**
 * Whether search engines may list a page: never when the whole site is switched off, and not
 * when the page itself is hidden (links on it may still be followed).
 */
export function robotsFor(seo: Pick<SeoContext, "allowIndexing">, noIndex = false): Metadata["robots"] {
  if (!seo.allowIndexing) return { index: false, follow: false };
  return noIndex ? { index: false, follow: true } : { index: true, follow: true };
}

/** Site-wide metadata (the public layout): title template, defaults, indexing and verification codes. */
export function siteMetadata(seo: SeoContext, fallback: { title: string; description: string }): Metadata {
  const title = seo.defaultTitle || fallback.title;
  const description = seo.defaultDescription || fallback.description;
  const images = seo.defaultImage ? [{ url: photo(seo.defaultImage, 1200), width: 1200, height: 630, alt: seo.siteName }] : undefined;
  return {
    title: { default: title, template: `%s | ${seo.siteName}` },
    description,
    applicationName: seo.siteName,
    ...(seo.keywords.length > 0 ? { keywords: seo.keywords } : {}),
    alternates: { canonical: "/" },
    openGraph: { type: "website", siteName: seo.siteName, locale: "en_US", url: "/", title, description, images },
    twitter: { card: "summary_large_image", title, description, images: images?.map((i) => i.url) },
    robots: robotsFor(seo),
    verification: {
      ...(seo.googleVerification ? { google: seo.googleVerification } : {}),
      ...(seo.bingVerification ? { other: { "msvalidate.01": seo.bingVerification } } : {}),
    },
    formatDetection: { telephone: false },
  };
}

/**
 * Per-page metadata with consistent canonical, Open Graph and Twitter tags. The sharing image
 * falls back to the default one (a page's Open Graph tags replace the layout's, images included).
 */
export function pageMetadata({
  title,
  description,
  path,
  image,
  noIndex = false,
  seo,
}: {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  noIndex?: boolean;
  seo: SeoContext;
}): Metadata {
  const source = image || seo.defaultImage;
  const images = source ? [{ url: photo(source, 1200), width: 1200, height: 630, alt: title }] : undefined;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", title: `${title} | ${seo.siteName}`, description, url: path, images },
    twitter: { card: "summary_large_image", title: `${title} | ${seo.siteName}`, description, images: images?.map((i) => i.url) },
    robots: robotsFor(seo, noIndex),
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [{ name: "Home", path: "/" }, ...items].map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}
