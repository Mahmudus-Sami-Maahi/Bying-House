/*
 * The sections of Admin → Site blocks, one page each (/admin/site-blocks/<slug>).
 * The URL slug is written for people; `key` is the block's key in the API. A new block is added
 * here (and in the API's block-types.ts), and gets its own page and menu entry without other changes.
 */

export type SiteBlockKey = "header" | "footer" | "intro" | "theme";
/** Every block the API stores, including the two edited under SEO (search engines, company profiles). */
export type BlockKey = SiteBlockKey | "search" | "organization";

export interface SiteBlockSection {
  slug: string;
  key: SiteBlockKey;
  label: string;
  /** One line under the label in the section menu. */
  summary: string;
  icon: "header" | "footer" | "intro" | "theme";
  /** Where related settings live, shown beside the editor. */
  related?: { href: string; label: string; text: string }[];
}

export const SITE_BLOCK_SECTIONS: readonly SiteBlockSection[] = [
  {
    slug: "header",
    key: "header",
    label: "Header",
    summary: "Logo, button, WhatsApp",
    icon: "header",
    related: [{ href: "/admin/navigation", label: "Navigation", text: "Menu links" }],
  },
  {
    slug: "footer",
    key: "footer",
    label: "Footer",
    summary: "Tagline, columns, social",
    icon: "footer",
    related: [
      { href: "/admin/navigation", label: "Navigation", text: "Footer links" },
      { href: "/admin/settings", label: "Site settings", text: "Address and phones" },
    ],
  },
  { slug: "intro-screen", key: "intro", label: "Intro screen", summary: "Branded first-visit screen", icon: "intro" },
  { slug: "theme-colours", key: "theme", label: "Theme colours", summary: "Website colour scheme", icon: "theme" },
];

export const SITE_BLOCKS_HOME = `/admin/site-blocks/${SITE_BLOCK_SECTIONS[0].slug}`;

export function siteBlockSection(slug: string): SiteBlockSection | undefined {
  return SITE_BLOCK_SECTIONS.find((s) => s.slug === slug);
}

/** The editor page of a block, by its API key (used by links such as "where is this image used"). */
export function siteBlockHref(key: string): string {
  const section = SITE_BLOCK_SECTIONS.find((s) => s.key === key);
  return section ? `/admin/site-blocks/${section.slug}` : SITE_BLOCKS_HOME;
}

/** Admin areas with one page per section, and the section their bare address opens. */
const AREA_HOMES: Record<string, string> = {
  "/admin/site-blocks": SITE_BLOCKS_HOME,
  "/admin/seo": "/admin/seo/check",
};

/**
 * The bare address of an area with one page per section (Site blocks, SEO) has no page of its own:
 * it opens the first section. Used by the proxy (every request) and by the sign-in redirect, which
 * a Server Action performs without the proxy.
 */
export function openAreaHome(path: string): string {
  const match = /^(\/admin\/[a-z-]+)\/?(\?.*)?$/.exec(path);
  const home = match ? AREA_HOMES[match[1]] : undefined;
  return home ? `${home}${match![2] ?? ""}` : path;
}
