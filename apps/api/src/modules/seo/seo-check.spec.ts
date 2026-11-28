import { checkSeo, effectiveDescription, effectiveTitle, type SeoItemInput, type SeoSiteInput } from './seo-check.js';

const site: SeoSiteInput = {
  siteName: 'MetaMax Fashions',
  defaultTitle: 'MetaMax Fashions — Garments Buying House',
  defaultDescription: 'A Dhaka-based garments buying house for apparel sourcing, product development and quality assurance.',
  hasDefaultImage: true,
  allowIndexing: true,
};
const goodDescription = 'Knit, woven and denim sourcing from audited partner factories in Bangladesh, with QA on every order.';
const page = (over: Partial<SeoItemInput> = {}): SeoItemInput => ({
  kind: 'page',
  id: '01a1ffdc-0000-7000-8000-000000000001',
  name: 'Services',
  path: '/services',
  published: true,
  seoTitle: 'Apparel Sourcing Services',
  seoDescription: goodDescription,
  hasImage: true,
  noIndex: false,
  ...over,
});
const warnings = (result: { issues: { level: string; message: string }[] }) => result.issues.filter((i) => i.level === 'warning').map((i) => i.message);

describe('SEO check', () => {
  it('builds titles and descriptions the way the website does', () => {
    expect(effectiveTitle(page(), site)).toBe('Apparel Sourcing Services | MetaMax Fashions');
    expect(effectiveTitle(page({ seoTitle: null }), site)).toBe('Services | MetaMax Fashions');
    expect(effectiveTitle(page({ path: '/', seoTitle: null }), site)).toBe(site.defaultTitle);
    const category = page({ kind: 'category', name: 'Denim', seoTitle: null, seoDescription: null, fallbackDescription: 'Jeans. MOQ 500, lead time 60 days.' });
    expect(effectiveTitle(category, site)).toBe('Denim Manufacturer & Sourcing in Bangladesh | MetaMax Fashions');
    expect(effectiveDescription(category, site)).toBe('Jeans. MOQ 500, lead time 60 days.');
    expect(effectiveDescription(page({ seoDescription: '  ' }), site)).toBe(site.defaultDescription);
  });

  it('passes a complete page without warnings', () => {
    const { items, summary } = checkSeo(site, [page()]);
    expect(warnings(items[0])).toEqual([]);
    expect(summary).toEqual({ total: 1, indexable: 1, withWarnings: 0 });
  });

  it('warns about long titles, short or long descriptions and a missing description', () => {
    const long = checkSeo(site, [page({ seoTitle: 'A'.repeat(55) })]).items[0];
    expect(warnings(long)[0]).toMatch(/title is 74 characters/);
    expect(warnings(checkSeo(site, [page({ seoDescription: 'Too short.' })]).items[0])[0]).toMatch(/short \(10 characters\)/);
    expect(warnings(checkSeo(site, [page({ seoDescription: 'x'.repeat(200) })]).items[0])[0]).toMatch(/200 characters/);
    expect(warnings(checkSeo(site, [page({ seoDescription: null })]).items[0])).toContain(
      'No description: uses the default description, the same on every page that has none.',
    );
  });

  it('flags the same title or description on two listed pages, but not on hidden or draft ones', () => {
    const a = page({ id: '01a1ffdc-0000-7000-8000-00000000000a', name: 'A', path: '/a' });
    const b = page({ id: '01a1ffdc-0000-7000-8000-00000000000b', name: 'B', path: '/b' });
    const both = checkSeo(site, [a, b]).items;
    expect(warnings(both[0])).toEqual(['Same title as “B”.', 'Same description as “B”.']);
    const hidden = checkSeo(site, [a, { ...b, noIndex: true }]).items;
    expect(warnings(hidden[0])).toEqual([]);
    expect(hidden[1].indexable).toBe(false);
    expect(checkSeo(site, [a, { ...b, published: false }]).items[0].issues).toEqual([]);
  });

  it('reports the site-wide switch and defaults', () => {
    const off = checkSeo({ ...site, allowIndexing: false, hasDefaultImage: false }, [page({ hasImage: false })]);
    expect(off.site.issues.map((i) => i.message)).toEqual([
      'Search engines are asked not to list any page (SEO → Search engines).',
      'No default sharing image: links shared on social media may show no picture.',
    ]);
    expect(off.summary.indexable).toBe(0);
    expect(warnings(off.items[0])).toEqual(['No sharing image, and no default sharing image is set.']);
  });
});
