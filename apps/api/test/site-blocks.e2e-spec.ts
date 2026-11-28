import type { NestExpressApplication } from '@nestjs/platform-express';
import { importWebContent } from '../src/database/import/import-web-content.js';
import { webContentSnapshot } from '../src/database/import/web-content.snapshot.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { adminClient, publicClient, signInAll, type Who } from './utils/admin-client.js';
import { createTestUsers } from './utils/auth-fixtures.js';
import { createTestApp } from './utils/create-test-app.js';
import { createTestPrismaClient, truncateAllTables } from './utils/test-database.js';

/**
 * Phase 13: site blocks (header, footer, intro screen, theme colours), site settings and the
 * public `/site` call the website layout is built from.
 */
describe('Site blocks and settings (e2e)', () => {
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
    tokens = await signInAll(app, await createTestUsers(prisma));
  });

  it('lists the blocks with their fields and original values', async () => {
    const blocks = (await as('owner').get('/site-blocks').expect(200)).body.data as { key: string; fields: unknown[]; data: object }[];
    expect(blocks.map((b) => b.key)).toEqual(['header', 'footer', 'intro', 'theme', 'search', 'organization']);
    for (const block of blocks) expect(block.fields.length).toBeGreaterThan(0);
    const header = (await as('owner').get('/site-blocks/header').expect(200)).body.data;
    expect(header.data).toMatchObject({ logoMode: 'builtin', showCta: true, ctaHref: '/contact?type=quotation' });
    await as('owner').get('/site-blocks/sidebar').expect(422);
  });

  it('saves a block (missing fields take their defaults), audits it and serves it on the public site', async () => {
    const saved = await as('owner')
      .put('/site-blocks/header', { data: { ctaLabel: 'Talk to us', ctaHref: '/contact', showWhatsappButton: false } })
      .expect(200);
    expect(saved.body.data.data).toMatchObject({
      ctaLabel: 'Talk to us',
      ctaHref: '/contact',
      showWhatsappButton: false,
      logoMode: 'builtin',
      showCta: true,
    });

    const site = (await pub()('/site').expect(200)).body.data;
    expect(site.blocks.header).toMatchObject({ ctaLabel: 'Talk to us', showWhatsappButton: false });
    expect(site.blocks.footer.tagline).toBe('Reliable apparel sourcing,');
    expect(site.settings).not.toHaveProperty('createdAt');

    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'site_block.update', entityId: 'header' } });
    expect(audit.changes).toHaveProperty('ctaLabel');
  });

  it('refuses unsafe links, unknown images and fields of the wrong type, naming the field', async () => {
    const bad = async (data: object) => (await as('owner').put('/site-blocks/header', { data }).expect(422)).body.error.details;
    expect((await bad({ ctaHref: '/.//evil.example' }))[0].path).toBe('data.ctaHref');
    expect((await bad({ ctaHref: 'javascript:alert(1)' }))[0].path).toBe('data.ctaHref');
    expect((await bad({ showCta: 'yes' }))[0].path).toBe('data.showCta');
    expect((await bad({ logoLight: '01a1ff2d-0000-7000-8000-000000000000' }))[0].path).toMatch(/logoLight/);

    const social = await as('owner')
      .put('/site-blocks/footer', { data: { social: [{ platform: 'facebook', url: 'http://insecure.example' }] } })
      .expect(422);
    expect(social.body.error.details[0].path).toMatch(/^data\.social\.0\.url/);
  });

  it('stores a theme preset with its colours, and refuses custom colours that are hard to read', async () => {
    const preset = await as('owner').put('/site-blocks/theme', { data: { preset: 'original' } }).expect(200);
    expect(Object.keys(preset.body.data.data).length).toBeGreaterThan(1);

    const unreadable = { ...preset.body.data.data, preset: 'custom' } as Record<string, string>;
    const colourKeys = Object.keys(unreadable).filter((k) => /^#[0-9a-f]{6}$/i.test(String(unreadable[k])));
    expect(colourKeys.length).toBeGreaterThan(1);
    // Every colour the same: text can no longer be told apart from its background.
    for (const k of colourKeys) unreadable[k] = '#777777';
    const refused = await as('owner').put('/site-blocks/theme', { data: unreadable }).expect(422);
    expect(refused.body.error.details.length).toBeGreaterThan(0);
  });

  it('keeps site blocks and settings to admins with settings.manage', async () => {
    await as('editor').get('/site-blocks').expect(403);
    await as('editor').put('/site-blocks/intro', { data: { enabled: false } }).expect(403);
    await as('sales').get('/settings').expect(403);
    await as('editor').patch('/settings', { tagline: 'Not allowed' }).expect(403);

    const settings = (await as('owner').get('/settings').expect(200)).body.data;
    expect(settings.siteName).toBe('MetaMax Fashions');
  });
});
