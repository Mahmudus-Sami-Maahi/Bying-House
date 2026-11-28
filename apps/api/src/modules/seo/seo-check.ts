/*
 * The SEO check (Admin → SEO → SEO check): what search engines will see for every page and
 * product category, and what is worth improving. Pure functions, so the rules are unit-tested.
 *
 * The titles and descriptions are worked out the same way the website does
 * (apps/web components/page-sections/page-view.tsx cmsPageMetadata and app/(site)/products/[slug]):
 * - page: search title, else the page name; description, else the site's default description;
 *   the home page shows its title alone, every other page gets " | <site name>" after it;
 * - category: search title, else "<name> Manufacturer & Sourcing in Bangladesh"; description,
 *   else the category text with MOQ and lead time.
 */

/** Search results show about this many characters of a title and of a description. */
export const TITLE_MAX = 60;
export const DESCRIPTION_MIN = 70;
export const DESCRIPTION_MAX = 160;

export interface SeoSiteInput {
  siteName: string;
  defaultTitle: string;
  defaultDescription: string;
  hasDefaultImage: boolean;
  allowIndexing: boolean;
}

export interface SeoItemInput {
  kind: 'page' | 'category';
  id: string;
  name: string;
  path: string;
  published: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  /** Category only: the text the website builds a description from when none is set. */
  fallbackDescription?: string;
  hasImage: boolean;
  noIndex: boolean;
}

export interface SeoIssue {
  level: 'warning' | 'info';
  message: string;
}

export interface SeoItemResult extends SeoItemInput {
  /** The title in search results and on the browser tab. */
  title: string;
  /** The description in search results. */
  description: string;
  /** Listed by search engines: published, not hidden, and indexing switched on for the site. */
  indexable: boolean;
  issues: SeoIssue[];
}

export interface SeoOverview {
  site: SeoSiteInput & { issues: SeoIssue[] };
  items: SeoItemResult[];
  summary: { total: number; indexable: number; withWarnings: number };
}

const clean = (value: string | null | undefined) => (value ?? '').trim();

export function effectiveTitle(item: SeoItemInput, site: SeoSiteInput): string {
  const own = clean(item.seoTitle);
  if (item.kind === 'category') return `${own || `${item.name} Manufacturer & Sourcing in Bangladesh`} | ${site.siteName}`;
  if (item.path === '/') return own || site.defaultTitle;
  return `${own || item.name} | ${site.siteName}`;
}

export function effectiveDescription(item: SeoItemInput, site: SeoSiteInput): string {
  const own = clean(item.seoDescription);
  if (own) return own;
  return item.kind === 'category' ? clean(item.fallbackDescription) : site.defaultDescription;
}

function lengthIssues(title: string, description: string): SeoIssue[] {
  const issues: SeoIssue[] = [];
  if (title.length > TITLE_MAX) {
    issues.push({ level: 'warning', message: `The title is ${title.length} characters; search results show about ${TITLE_MAX}, so the end is cut off.` });
  }
  if (description.length > DESCRIPTION_MAX) {
    issues.push({ level: 'warning', message: `The description is ${description.length} characters; search results show about ${DESCRIPTION_MAX}.` });
  } else if (description.length < DESCRIPTION_MIN) {
    issues.push({
      level: 'warning',
      message: `The description is short (${description.length} characters); ${DESCRIPTION_MIN}–${DESCRIPTION_MAX} gives search engines a better summary.`,
    });
  }
  return issues;
}

export function checkSeo(site: SeoSiteInput, items: readonly SeoItemInput[]): SeoOverview {
  const results: SeoItemResult[] = items.map((item) => {
    const title = effectiveTitle(item, site);
    const description = effectiveDescription(item, site);
    const indexable = site.allowIndexing && item.published && !item.noIndex;
    const issues: SeoIssue[] = [];

    if (!item.published) issues.push({ level: 'info', message: 'Draft: not on the website yet.' });
    if (item.noIndex) issues.push({ level: 'info', message: 'Hidden from search engines (noindex, not in the sitemap).' });
    if (!clean(item.seoTitle)) {
      issues.push({ level: 'info', message: item.path === '/' ? 'No search title: uses the default title.' : 'No search title: uses the name.' });
    }
    if (!clean(item.seoDescription)) {
      issues.push(
        item.kind === 'page'
          ? { level: 'warning', message: 'No description: uses the default description, the same on every page that has none.' }
          : { level: 'info', message: 'No description: built from the category text, MOQ and lead time.' },
      );
    }
    issues.push(...lengthIssues(title, description));
    if (item.kind === 'page' && !item.hasImage) {
      issues.push(
        site.hasDefaultImage
          ? { level: 'info', message: 'No sharing image: uses the default sharing image.' }
          : { level: 'warning', message: 'No sharing image, and no default sharing image is set.' },
      );
    }
    return { ...item, title, description, indexable, issues };
  });

  // The same title or description on two listed pages: search engines cannot tell them apart.
  const listed = results.filter((r) => r.indexable);
  for (const result of listed) {
    const sameTitle = listed.find((other) => other !== result && other.title.toLowerCase() === result.title.toLowerCase());
    if (sameTitle) result.issues.push({ level: 'warning', message: `Same title as “${sameTitle.name}”.` });
    const ownDescription = clean(result.seoDescription) || result.kind === 'category';
    const sameDescription =
      ownDescription && listed.find((other) => other !== result && other.description.toLowerCase() === result.description.toLowerCase());
    if (sameDescription) result.issues.push({ level: 'warning', message: `Same description as “${sameDescription.name}”.` });
  }

  const siteIssues: SeoIssue[] = [];
  if (!site.allowIndexing) {
    siteIssues.push({ level: 'warning', message: 'Search engines are asked not to list any page (SEO → Search engines).' });
  }
  if (site.defaultDescription.length > DESCRIPTION_MAX || site.defaultDescription.length < DESCRIPTION_MIN) {
    siteIssues.push({
      level: 'warning',
      message: `The default description is ${site.defaultDescription.length} characters; ${DESCRIPTION_MIN}–${DESCRIPTION_MAX} works best.`,
    });
  }
  if (site.defaultTitle.length > TITLE_MAX) {
    siteIssues.push({ level: 'warning', message: `The default title is ${site.defaultTitle.length} characters; search results show about ${TITLE_MAX}.` });
  }
  if (!site.hasDefaultImage) siteIssues.push({ level: 'info', message: 'No default sharing image: links shared on social media may show no picture.' });

  return {
    site: { ...site, issues: siteIssues },
    items: results,
    summary: {
      total: results.length,
      indexable: listed.length,
      withWarnings: results.filter((r) => r.issues.some((i) => i.level === 'warning')).length,
    },
  };
}
