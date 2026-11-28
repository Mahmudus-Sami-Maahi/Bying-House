/*
 * The sections of Admin → SEO, one page each (/admin/seo/<slug>). The SEO check is open to
 * content editors (they fix page titles and descriptions); the site-wide settings need
 * settings.manage, like Site settings.
 */

export type SeoSectionSlug = "check" | "general" | "search-engines" | "company-profiles";

export interface SeoSection {
  slug: SeoSectionSlug;
  label: string;
  summary: string;
  icon: "check" | "general" | "search" | "organization";
  permission: "content.write" | "settings.manage";
}

export const SEO_SECTIONS: readonly SeoSection[] = [
  { slug: "check", label: "SEO check", summary: "Titles and descriptions of every page", icon: "check", permission: "content.write" },
  { slug: "general", label: "General", summary: "Default title, description, image", icon: "general", permission: "settings.manage" },
  { slug: "search-engines", label: "Search engines", summary: "Indexing, Google and Bing", icon: "search", permission: "settings.manage" },
  { slug: "company-profiles", label: "Company profiles", summary: "Company details for Google", icon: "organization", permission: "settings.manage" },
];

export const SEO_HOME = "/admin/seo/check";

export function seoSection(slug: string): SeoSection | undefined {
  return SEO_SECTIONS.find((s) => s.slug === slug);
}
