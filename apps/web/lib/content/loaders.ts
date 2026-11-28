import "server-only";
import type { LucideIcon } from "lucide-react";
import { cacheLife, cacheTag } from "next/cache";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ApiError, type Fetched, publicGetResilient } from "@/lib/api/client";
import { iconFor } from "@/lib/icons";
import type { SeoContext } from "@/lib/seo";
import { readFooter, readHeader, readIntro, readOrganization, readSearch, themeCss } from "./site-blocks";

/*
 * Public content, read from the API and cached by Next.js (design §10.5, D14).
 *
 * - Each `cached*` function is a "use cache" scope tagged with the same names
 *   the API sends in its revalidation webhooks, so an admin edit refreshes
 *   exactly the pages that show it. `cacheLife("hours")` is only a safety net.
 * - If the API is down, the last good copy of an answer is used (Phase 11),
 *   and cached for about a minute only, so fresh content returns quickly.
 * - Each exported `get*` first awaits `connection()`: the API is called at
 *   request time, never during `next build`, so the web image builds without
 *   a running API. Callers must therefore sit inside a <Suspense> boundary.
 * - A failed API call throws and is NOT cached; the page's error boundary shows.
 * - Return shapes match what the existing components already render.
 */

type Item = { icon: LucideIcon; title: string; body: string };

/** Short lifetime for a fallback copy: retry the API soon (Phase 11). */
const FALLBACK_LIFE = { stale: 30, revalidate: 30, expire: 120 };

/** Sets the cache lifetime for this answer (one call per cached function run) and returns its data. */
function settle<T>(result: Fetched<T>): T {
  if (result.stale) cacheLife(FALLBACK_LIFE);
  else cacheLife("hours");
  return result.data;
}

// ---------------------------------------------------------------- site

async function cachedSite() {
  "use cache";
  cacheTag("settings", "navigation");
  return settle(await publicGetResilient("/api/v1/public/site"));
}

export type SiteData = Awaited<ReturnType<typeof cachedSite>>;
export type SiteSettings = SiteData["settings"];
export type MenuItem = SiteData["menus"][string][number];

export async function getSite(): Promise<SiteData> {
  await connection();
  return cachedSite();
}

/** The header, footer, intro and theme blocks (Admin → Header & footer), typed and with defaults. */
export async function getSiteBlocks() {
  const site = await getSite();
  const blocks = (site as { blocks?: Record<string, Record<string, unknown>> }).blocks ?? {};
  return {
    header: readHeader(blocks.header),
    footer: readFooter(blocks.footer),
    intro: readIntro(blocks.intro),
    /** CSS overriding the colour tokens, or "" for the original colours. */
    themeCss: themeCss(blocks.theme),
    /** Admin → SEO → Search engines. */
    search: readSearch(blocks.search),
    /** Admin → SEO → Company profiles. */
    organization: readOrganization(blocks.organization),
  };
}

/** What every page's metadata needs from Admin → SEO (site-wide switch and defaults). */
export async function getSeoContext(): Promise<SeoContext> {
  const [{ settings }, { search }] = await Promise.all([getSite(), getSiteBlocks()]);
  return {
    siteName: settings.siteName,
    defaultTitle: settings.defaultSeoTitle,
    defaultDescription: settings.defaultSeoDescription,
    keywords: settings.seoKeywords,
    defaultImage: settings.defaultOgImage?.url ?? null,
    allowIndexing: search.allowIndexing,
    googleVerification: search.googleVerification,
    bingVerification: search.bingVerification,
  };
}

export function whatsappLink(settings: Pick<SiteSettings, "whatsappNumber">, text = "Hello MetaMax Fashions, I would like to discuss a sourcing inquiry.") {
  return settings.whatsappNumber ? `https://wa.me/${settings.whatsappNumber}?text=${encodeURIComponent(text)}` : null;
}

// ------------------------------------------------------------- catalog

async function cachedCategories() {
  "use cache";
  cacheTag("catalog");
  return settle(await publicGetResilient("/api/v1/public/catalog/categories"));
}

export interface CategoryCardData {
  slug: string;
  name: string;
  short: string;
  tagline: string;
  description: string;
  /** Banner image URL, or "" when the category has none. */
  cover: string;
  coverAlt: string;
  moq: string;
  leadTime: string;
  sizes: string;
  /** Hidden from search engines (left out of the sitemap). */
  noIndex: boolean;
}

export async function getCategories(): Promise<CategoryCardData[]> {
  await connection();
  return (await cachedCategories()).map((c) => ({
    slug: c.slug,
    name: c.name,
    short: c.shortName,
    tagline: c.tagline,
    description: c.description,
    cover: c.cover?.url ?? "",
    coverAlt: c.cover?.alt ?? "",
    moq: c.moq,
    leadTime: c.leadTime,
    sizes: c.sizes,
    noIndex: c.noIndex,
  }));
}

async function cachedCategory(slug: string) {
  "use cache";
  cacheTag("catalog", `category:${slug}`);
  try {
    return settle(await publicGetResilient("/api/v1/public/catalog/categories/{slug}", { params: { slug } }));
  } catch (error) {
    // "Not found" is a stable answer worth caching (until the catalog changes).
    if (error instanceof ApiError && error.status === 404) {
      cacheLife("hours");
      return null;
    }
    throw error;
  }
}

/** A published category page, or notFound(). */
export async function getCategory(slug: string) {
  await connection();
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) notFound();
  const c = await cachedCategory(slug);
  if (!c) notFound();
  return {
    ...c,
    short: c.shortName,
    cover: c.cover?.url ?? "",
    coverAlt: c.cover?.alt ?? "",
    gallery: c.gallery.map((g) => g.url),
    styles: c.styles.map((s) => ({ name: s.name, image: s.image.url, fabric: s.fabric, detail: s.detail })),
  };
}

export type CategoryPageData = Awaited<ReturnType<typeof getCategory>>;

export interface CategoryShowcaseData extends CategoryCardData {
  /** Published styles in the category. */
  styleCount: number;
  /** A second photo (first gallery image) revealed on hover, or "". */
  hoverImage: string;
}

/**
 * Categories for the Collections showcase: the card data plus each category's style count and a
 * second photo, read from the (cached) category pages. A category whose page cannot be read still
 * gets its card, without the extras.
 */
export async function getCategoryShowcase(): Promise<CategoryShowcaseData[]> {
  const categories = await getCategories();
  const details = await Promise.all(categories.map((c) => cachedCategory(c.slug).catch(() => null)));
  return categories.map((c, i) => ({
    ...c,
    styleCount: details[i]?.styles.length ?? 0,
    hoverImage: details[i]?.gallery[0]?.url ?? "",
  }));
}

async function cachedStyles() {
  "use cache";
  cacheTag("catalog");
  return settle(await publicGetResilient("/api/v1/public/catalog/styles"));
}

/** Styles for the collections explorer. */
export async function getAllStyles() {
  await connection();
  return (await cachedStyles()).map((s) => ({
    id: s.id,
    name: s.name,
    image: s.image.url,
    fabric: s.fabric,
    detail: s.detail,
    category: s.categorySlug,
    categoryName: s.categoryName,
  }));
}

// --------------------------------------------------------- collections

async function cachedServices() {
  "use cache";
  cacheTag("services");
  return settle(await publicGetResilient("/api/v1/public/services"));
}

export async function getServices(): Promise<(Item & { slug: string; points: string[] })[]> {
  await connection();
  return (await cachedServices()).map((s) => ({ slug: s.slug, icon: iconFor(s.iconKey), title: s.title, body: s.body, points: s.points }));
}

async function cachedTestimonials() {
  "use cache";
  cacheTag("testimonials");
  return settle(await publicGetResilient("/api/v1/public/testimonials"));
}

export async function getTestimonials() {
  await connection();
  return (await cachedTestimonials()).map((t) => ({ quote: t.quote, name: t.authorRole, company: t.company }));
}

async function cachedStats(group: "HEADLINE" | "CAPACITY") {
  "use cache";
  cacheTag("stats");
  return settle(await publicGetResilient("/api/v1/public/stats", { query: { group } }));
}

export async function getStats(group: "HEADLINE" | "CAPACITY") {
  await connection();
  return (await cachedStats(group)).map((s) => ({
    value: s.value,
    decimals: s.decimals,
    prefix: s.prefix,
    suffix: s.suffix,
    label: s.label,
    detail: s.detail ?? undefined,
  }));
}

async function cachedCertifications() {
  "use cache";
  cacheTag("certifications");
  return settle(await publicGetResilient("/api/v1/public/certifications"));
}

export async function getStandards() {
  await connection();
  return (await cachedCertifications()).map((c) => ({ name: c.name, note: c.note }));
}

async function cachedMarkets() {
  "use cache";
  cacheTag("markets");
  return settle(await publicGetResilient("/api/v1/public/markets"));
}

export async function getMarkets(): Promise<string[]> {
  await connection();
  return (await cachedMarkets()).map((m) => m.name);
}

async function cachedProcessSteps() {
  "use cache";
  cacheTag("process-steps");
  return settle(await publicGetResilient("/api/v1/public/process-steps"));
}

/** "How we work" steps; the number shown is the position (01, 02…). */
export async function getProcess() {
  await connection();
  return (await cachedProcessSteps()).map((p, i) => ({ step: String(i + 1).padStart(2, "0"), title: p.title, body: p.body }));
}

async function cachedQualitySteps() {
  "use cache";
  cacheTag("quality-steps");
  return settle(await publicGetResilient("/api/v1/public/quality-steps"));
}

export async function getQualitySteps() {
  await connection();
  return (await cachedQualitySteps()).map((q) => ({ title: q.title, body: q.body }));
}

async function cachedCapabilities() {
  "use cache";
  cacheTag("capabilities");
  return settle(await publicGetResilient("/api/v1/public/capabilities"));
}

export async function getCapabilities(): Promise<Item[]> {
  await connection();
  return (await cachedCapabilities()).map((c) => ({ icon: iconFor(c.iconKey), title: c.title, body: c.body }));
}

async function cachedPillars() {
  "use cache";
  cacheTag("sustainability-pillars");
  return settle(await publicGetResilient("/api/v1/public/sustainability-pillars"));
}

export async function getSustainability(): Promise<(Item & { image: string })[]> {
  await connection();
  return (await cachedPillars()).map((p) => ({ icon: iconFor(p.iconKey), title: p.title, body: p.body, image: p.image?.url ?? "" }));
}

async function cachedValues() {
  "use cache";
  cacheTag("values");
  return settle(await publicGetResilient("/api/v1/public/values"));
}

export async function getValues(): Promise<Item[]> {
  await connection();
  return (await cachedValues()).map((v) => ({ icon: iconFor(v.iconKey), title: v.title, body: v.body }));
}

async function cachedFeaturedTeam() {
  "use cache";
  cacheTag("team");
  return settle(await publicGetResilient("/api/v1/public/team", { query: { featured: "true" } }));
}

/** The Managing Director (first featured team member), or null. */
export async function getManagingDirector() {
  await connection();
  const md = (await cachedFeaturedTeam())[0];
  if (!md) return null;
  return { name: md.name, nickname: md.nickname, title: md.jobTitle, email: md.email, portrait: md.portrait?.url ?? null };
}

// --------------------------------------------------------------- pages

async function cachedPage(slug: string) {
  "use cache";
  cacheTag(`page:${slug}`, "pages");
  try {
    return settle(await publicGetResilient("/api/v1/public/pages/{slug}", { params: { slug } }));
  } catch (error) {
    // An unpublished page is a stable answer worth caching (until the page changes).
    if (error instanceof ApiError && error.status === 404) {
      cacheLife("hours");
      return null;
    }
    throw error;
  }
}

export type PageData = NonNullable<Awaited<ReturnType<typeof cachedPage>>>;
export type PageSection = PageData["sections"][number];

/** A published page with its visible sections (design §10.3), or notFound(). */
export async function getPage(slug: string): Promise<PageData> {
  await connection();
  const page = await cachedPage(slug);
  if (!page) notFound();
  return page;
}

/** Same as getPage, but null instead of notFound() (for optional links such as the privacy policy). */
export async function findPage(slug: string): Promise<PageData | null> {
  await connection();
  return cachedPage(slug);
}

async function cachedPageList() {
  "use cache";
  cacheTag("sitemap");
  return settle(await publicGetResilient("/api/v1/public/pages"));
}

/** Published pages for the sitemap. */
export async function getPublishedPages() {
  await connection();
  return cachedPageList();
}
