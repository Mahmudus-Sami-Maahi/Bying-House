import type { MetadataRoute } from "next";
import { getCategories, getPublishedPages, getSeoContext } from "@/lib/content/loaders";
import { absoluteUrl } from "@/lib/site";

/** Search-engine hints per path; pages not listed get the defaults. */
const HINTS: Record<string, { priority: number; changeFrequency: "weekly" | "monthly" | "yearly" }> = {
  "/": { priority: 1, changeFrequency: "weekly" },
  "/products": { priority: 0.9, changeFrequency: "weekly" },
  "/services": { priority: 0.9, changeFrequency: "monthly" },
  "/custom-design": { priority: 0.8, changeFrequency: "monthly" },
  "/manufacturing": { priority: 0.8, changeFrequency: "monthly" },
  "/contact": { priority: 0.8, changeFrequency: "yearly" },
  "/managing-director": { priority: 0.6, changeFrequency: "yearly" },
  "/privacy": { priority: 0.3, changeFrequency: "yearly" },
};

/**
 * Built at request time (cached): published pages and categories come from the CMS. Pages and
 * categories hidden from search engines are left out, and so is everything while the whole site
 * is (Admin → SEO).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [seo, allPages, allCategories] = await Promise.all([getSeoContext(), getPublishedPages(), getCategories()]);
  if (!seo.allowIndexing) return [];
  const pages = allPages.filter((p) => !p.noIndex);
  const categories = allCategories.filter((c) => !c.noIndex);
  return [
    ...pages.map((p) => ({
      url: absoluteUrl(p.path),
      lastModified: p.updatedAt,
      ...(HINTS[p.path] ?? { priority: 0.7, changeFrequency: "monthly" as const }),
    })),
    ...categories.map((c) => ({
      url: absoluteUrl(`/products/${c.slug}`),
      priority: 0.8,
      changeFrequency: "monthly" as const,
    })),
  ];
}
