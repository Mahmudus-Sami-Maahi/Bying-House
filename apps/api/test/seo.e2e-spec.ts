import type { NestExpressApplication } from '@nestjs/platform-express';
import { importPageSections } from '../src/database/import/import-page-sections.js';
import { importWebContent } from '../src/database/import/import-web-content.js';
import { webContentSnapshot } from '../src/database/import/web-content.snapshot.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { adminClient, publicClient, signInAll, type Who } from './utils/admin-client.js';
import { createTestUsers } from './utils/auth-fixtures.js';
import { createTestApp } from './utils/create-test-app.js';
import { createTestPrismaClient, truncateAllTables } from './utils/test-database.js';

/**
 * SEO setup: the SEO check, hiding single pages and categories from search engines, and the
 * "search" and "organization" site blocks (indexing switch, verification codes, company profiles).
 */
describe('SEO (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let tokens: Record<Who, string>;
  const as = (who: Who) => adminClient(app, tokens[who]);
  const pub = () => publicClient(app);

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await truncateAllTables(prisma);
    await importWebContent(prisma, webContentSnapshot);
    await importPageSections(prisma);
    tokens = await signInAll(app, await createTestUsers(prisma));
  });

  it('checks every page and category, for content editors only', async () => {
    const res = await as('editor').get('/seo/overview').expect(200);
    const { site, items, summary } = res.body.data;
    const pages = await prisma.page.count();
    const categories = await prisma.productCategory.count();
    expect(items).toHaveLength(pages + categories);
    expect(summary.total).toBe(pages + categories);
    expect(site).toMatchObject({ siteName: 'MetaMax Fashions', allowIndexing: true });

    const home = items.find((i: { path: string }) => i.path === '/');
    expect(home).toMatchObject({ kind: 'page', title: expect.any(String), description: expect.any(String) });
    // The draft privacy page is not listed by search engines.
    expect(items.find((i: { path: string }) => i.path === '/privacy')).toMatchObject({ published: false, indexable: false });
    const category = items.find((i: { kind: string }) => i.kind === 'category');
    expect(category.title).toMatch(/ \| MetaMax Fashions$/);

    await as('sales').get('/seo/overview').expect(403);
  });

  it('hides a page from search engines, and shows it in the public answers and the check', async () => {
    const about = await prisma.page.findUniqueOrThrow({ where: { slug: 'about' } });
    expect((await pub()('/pages/about').expect(200)).body.data.noIndex).toBe(false);

    const saved = await as('editor').patch(`/pages/${about.id}`, { noIndex: true }).expect(200);
    expect(saved.body.data.noIndex).toBe(true);
    expect((await pub()('/pages/about').expect(200)).body.data.noIndex).toBe(true);
    const list = (await pub()('/pages').expect(200)).body.data as { slug: string; noIndex: boolean }[];
    expect(list.find((p) => p.slug === 'about')?.noIndex).toBe(true);

    const check = (await as('editor').get('/seo/overview').expect(200)).body.data;
    expect(check.items.find((i: { path: string }) => i.path === '/about')).toMatchObject({ noIndex: true, indexable: false });

    // Other fields are untouched, and the page can be shown again.
    expect((await as('editor').patch(`/pages/${about.id}`, { noIndex: false }).expect(200)).body.data).toMatchObject({
      noIndex: false,
      title: about.title,
    });
  });

  it('hides a category from search engines without changing anything else', async () => {
    const category = (await as('editor').get('/catalog/categories').expect(200)).body.data[0];
    const after = (await as('editor').patch(`/catalog/categories/${category.id}`, { noIndex: true }).expect(200)).body.data;
    expect(after).toMatchObject({ noIndex: true, status: category.status, name: category.name });
    const listed = (await pub()('/catalog/categories').expect(200)).body.data as { slug: string; noIndex: boolean }[];
    expect(listed.find((c) => c.slug === category.slug)?.noIndex).toBe(true);
    expect((await pub()(`/catalog/categories/${category.slug}`).expect(200)).body.data.noIndex).toBe(true);
  });

  it('stores only the code of a pasted verification tag, and refuses anything else', async () => {
    const saved = await as('owner')
      .put('/site-blocks/search', {
        data: { allowIndexing: false, googleVerification: '<meta name="google-site-verification" content="aBc-123_XyZ456" />', bingVerification: '' },
      })
      .expect(200);
    expect(saved.body.data.data).toEqual({ allowIndexing: false, googleVerification: 'aBc-123_XyZ456', bingVerification: '' });
    expect((await pub()('/site').expect(200)).body.data.blocks.search).toMatchObject({ allowIndexing: false, googleVerification: 'aBc-123_XyZ456' });
    expect((await as('editor').get('/seo/overview').expect(200)).body.data).toMatchObject({ site: { allowIndexing: false }, summary: { indexable: 0 } });

    const bad = await as('owner').put('/site-blocks/search', { data: { googleVerification: '"><script>alert(1)</script>' } }).expect(422);
    expect(bad.body.error.details[0].path).toBe('data.googleVerification');
    await as('editor').put('/site-blocks/search', { data: { allowIndexing: true } }).expect(403);
  });

  it('keeps company profiles to https:// addresses', async () => {
    const ok = await as('owner')
      .put('/site-blocks/organization', { data: { type: 'LocalBusiness', profiles: [{ url: 'https://g.page/metamax' }] } })
      .expect(200);
    expect(ok.body.data.data).toMatchObject({ type: 'LocalBusiness', useFooterSocial: true, profiles: [{ url: 'https://g.page/metamax' }] });
    const bad = await as('owner').put('/site-blocks/organization', { data: { profiles: [{ url: '/about' }] } }).expect(422);
    expect(bad.body.error.details[0].path).toBe('data.profiles.0.url');
    await as('owner').put('/site-blocks/organization', { data: { type: 'Restaurant' } }).expect(422);
  });
});
