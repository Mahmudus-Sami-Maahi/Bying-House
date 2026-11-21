import { createHmac } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { importWebContent } from '../src/database/import/import-web-content.js';
import { webContentSnapshot } from '../src/database/import/web-content.snapshot.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { RevalidationService } from '../src/infrastructure/revalidation/revalidation.service.js';
import { createTestUsers, PASSWORDS, type TestUsers } from './utils/auth-fixtures.js';
import { createTestApp } from './utils/create-test-app.js';
import { createTestPrismaClient, truncateAllTables } from './utils/test-database.js';

const SECRET = 'test-only-revalidate-secret-0000000000000000';

interface Webhook {
  body: string;
  signature: string | undefined;
}

/**
 * Phase 7: settings, navigation, shared collections, catalog, the public
 * read endpoints and the signed revalidation webhook, against a real database
 * filled by the content import.
 */
describe('Content management (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let users: TestUsers;
  let hookServer: Server;
  const webhooks: Webhook[] = [];
  const tokens: Partial<Record<keyof TestUsers, string>> = {};

  const http = () => request(app.getHttpServer());
  const as = (who: keyof TestUsers) => {
    const auth = { Authorization: `Bearer ${tokens[who]}` };
    return {
      get: (p: string) => http().get(`/api/v1/admin${p}`).set(auth),
      post: (p: string, body?: object) => http().post(`/api/v1/admin${p}`).set(auth).send(body),
      patch: (p: string, body: object) => http().patch(`/api/v1/admin${p}`).set(auth).send(body),
      put: (p: string, body: object) => http().put(`/api/v1/admin${p}`).set(auth).send(body),
      delete: (p: string) => http().delete(`/api/v1/admin${p}`).set(auth),
    };
  };
  const pub = (p: string) => http().get(`/api/v1/public${p}`);
  const flushWebhooks = () => app.get(RevalidationService).flush();
  const tagsSent = () => webhooks.flatMap((w) => (JSON.parse(w.body) as { tags: string[] }).tags);

  beforeAll(async () => {
    hookServer = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk: Buffer) => (body += chunk.toString()));
      req.on('end', () => {
        webhooks.push({ body, signature: req.headers['x-revalidate-signature'] as string | undefined });
        res.writeHead(200, { 'content-type': 'application/json' }).end('{"revalidated":true}');
      });
    });
    await new Promise<void>((resolve) => hookServer.listen(0, '127.0.0.1', resolve));
    const { port } = hookServer.address() as AddressInfo;

    prisma = createTestPrismaClient();
    app = await createTestApp({
      env: { REVALIDATE_URL: `http://127.0.0.1:${port}/api/revalidate`, REVALIDATE_SECRET: SECRET },
    });
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
    await new Promise((resolve) => hookServer.close(resolve));
  });

  beforeEach(async () => {
    await truncateAllTables(prisma);
    await importWebContent(prisma, webContentSnapshot);
    users = await createTestUsers(prisma);
    for (const who of ['owner', 'editor', 'sales'] as const) {
      const res = await http()
        .post('/api/v1/admin/auth/login')
        .send({ email: users[who].email, password: PASSWORDS[who] })
        .expect(200);
      tokens[who] = res.body.data.token;
    }
    webhooks.length = 0;
  });

  describe('public reads', () => {
    it('serves the imported site without a session', async () => {
      const site = await pub('/site').expect(200);
      expect(site.body.data.settings.siteName).toBe('MetaMax Fashions');
      expect(site.body.data.menus.header[0]).toMatchObject({ label: 'Company', href: null });
      expect(site.body.data.menus.header[0].children).toHaveLength(4);

      expect((await pub('/catalog/categories').expect(200)).body.data).toHaveLength(12);
      expect((await pub('/services').expect(200)).body.data).toHaveLength(11);
      const stats = (await pub('/stats?group=HEADLINE').expect(200)).body.data;
      expect(stats[1]).toMatchObject({ value: 2.5, decimals: 1, suffix: 'M+' });
    });

    it('returns only published items, in order', async () => {
      const first = (await as('editor').get('/services').expect(200)).body.data[0];
      await as('editor').patch(`/services/${first.id}`, { status: 'DRAFT' }).expect(200);

      const publicSlugs = (await pub('/services').expect(200)).body.data.map((s: { slug: string }) => s.slug);
      expect(publicSlugs).not.toContain(first.slug);
      expect(publicSlugs).toHaveLength(10);
      expect((await as('editor').get('/services').expect(200)).body.data).toHaveLength(11);
    });

    it('answers 404 for an unknown or unpublished category', async () => {
      await pub('/catalog/categories/not-a-category').expect(404);
      const cat = await prisma.productCategory.findUniqueOrThrow({ where: { slug: 'kidswear' } });
      await as('editor').patch(`/catalog/categories/${cat.id}`, { status: 'ARCHIVED' }).expect(200);
      await pub('/catalog/categories/kidswear').expect(404);
      expect((await pub('/catalog/categories').expect(200)).body.data).toHaveLength(11);
      expect((await pub('/catalog/styles?category=kidswear').expect(200)).body.data).toHaveLength(0);
    });
  });

  describe('permissions', () => {
    it('lets Editors manage content but not settings, and keeps Sales out', async () => {
      await as('editor').get('/services').expect(200);
      await as('editor').get('/navigation').expect(200);
      await as('editor').get('/catalog/categories').expect(200);
      expect((await as('editor').patch('/settings', { tagline: 'x' }).expect(403)).body.error.code).toBe('FORBIDDEN');

      await as('sales').get('/services').expect(403);
      await as('sales').get('/catalog/categories').expect(403);
      await http().get('/api/v1/admin/services').expect(401);

      await as('owner').patch('/settings', { tagline: 'Owners can.' }).expect(200);
    });
  });

  describe('shared collections', () => {
    it('creates as draft at the end, publishes, edits, deletes — with audit entries and webhooks', async () => {
      const created = await as('editor')
        .post('/services', {
          slug: 'testing-labs',
          iconKey: 'microscope',
          title: 'Testing labs',
          body: 'Accredited labs.',
          points: ['ISO 17025'],
        })
        .expect(201);
      expect(created.body.data).toMatchObject({ status: 'DRAFT', publishedAt: null, position: 11 });
      const id = created.body.data.id;

      const published = await as('editor').patch(`/services/${id}`, { status: 'PUBLISHED' }).expect(200);
      expect(published.body.data.publishedAt).not.toBeNull();
      expect((await pub('/services').expect(200)).body.data.at(-1).slug).toBe('testing-labs');

      // Unpublishing keeps the first publication date.
      const unpublished = await as('editor').patch(`/services/${id}`, { status: 'DRAFT' }).expect(200);
      expect(unpublished.body.data.publishedAt).toBe(published.body.data.publishedAt);

      await as('editor').patch(`/services/${id}`, { title: 'Testing laboratories' }).expect(200);
      await as('editor').delete(`/services/${id}`).expect(204);
      await as('editor').get(`/services/${id}`).expect(404);

      const actions = (await prisma.auditLog.findMany({ where: { entityId: id }, orderBy: { createdAt: 'asc' } })).map(
        (a) => a.action,
      );
      expect(actions).toEqual([
        'services.create',
        'services.update',
        'services.update',
        'services.update',
        'services.delete',
      ]);
      const update = await prisma.auditLog.findFirstOrThrow({
        where: { entityId: id, action: 'services.update', changes: { path: ['title'], not: 'null' } },
      });
      expect(update.adminUserId).toBe(users.editor.id);

      await flushWebhooks();
      expect(tagsSent()).toContain('services');
    });

    it('validates input and reports duplicates on the right field', async () => {
      const bad = await as('editor')
        .post('/services', { slug: 'Bad Slug', iconKey: 'x', title: '', body: 'b', points: [] })
        .expect(422);
      expect(bad.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual(['slug', 'title']);

      const dup = await as('editor')
        .post('/services', { slug: 'apparel-sourcing', iconKey: 'x', title: 'Dup', body: 'b', points: [] })
        .expect(422);
      expect(dup.body.error.details[0]).toMatchObject({ path: 'slug' });

      const unknownImage = await as('editor')
        .post('/certifications', { name: 'New cert', note: 'n', logoId: '01a1ff2d-0000-7000-8000-000000000000' })
        .expect(422);
      expect(unknownImage.body.error.details[0]).toMatchObject({ path: 'logoId' });
    });

    it('reorders a list, and refuses a list that does not match', async () => {
      const ids = (await as('editor').get('/markets').expect(200)).body.data.map((m: { id: string }) => m.id);
      const reversed = [...ids].reverse();
      const res = await as('editor').put('/markets/order', { ids: reversed }).expect(200);
      expect(res.body.data.map((m: { id: string }) => m.id)).toEqual(reversed);
      expect((await pub('/markets').expect(200)).body.data[0].name).toBe('South Africa');

      expect(
        (
          await as('editor')
            .put('/markets/order', { ids: reversed.slice(1) })
            .expect(409)
        ).body.error.code,
      ).toBe('ORDER_MISMATCH');
      await as('editor')
        .put('/markets/order', { ids: [...reversed.slice(1), reversed[1]] })
        .expect(409);
    });

    it('orders stats within their group, and appends a stat moved to another group', async () => {
      const headline = (await as('editor').get('/stats?group=HEADLINE').expect(200)).body.data;
      const capacity = (await as('editor').get('/stats?group=CAPACITY').expect(200)).body.data;
      expect(headline).toHaveLength(4);

      const reversed = headline.map((s: { id: string }) => s.id).reverse();
      await as('editor').put('/stats/order', { group: 'HEADLINE', ids: reversed }).expect(200);
      expect((await pub('/stats?group=HEADLINE').expect(200)).body.data[0].label).toBe('On-time delivery');

      const moved = await as('editor').patch(`/stats/${capacity[0].id}`, { group: 'HEADLINE' }).expect(200);
      expect(moved.body.data).toMatchObject({ group: 'HEADLINE', position: 4 });
      expect((await as('editor').get('/stats?group=CAPACITY').expect(200)).body.data).toHaveLength(3);
    });
  });

  describe('navigation', () => {
    it('adds, nests one level, hides, reorders and deletes menu items', async () => {
      const menus = (await as('editor').get('/navigation').expect(200)).body.data;
      const header = menus.find((m: { key: string }) => m.key === 'header');
      const company = header.items[0];

      const child = await as('editor')
        .post('/navigation/header/items', { label: 'Careers', href: '/careers', parentId: company.id })
        .expect(201);
      expect(child.body.data).toMatchObject({ parentId: company.id, position: 4 });

      // One level only.
      const nested = await as('editor')
        .post('/navigation/header/items', { label: 'Deep', href: '/x', parentId: child.body.data.id })
        .expect(422);
      expect(nested.body.error.details[0].path).toBe('parentId');
      // Links must be site paths or https.
      await as('editor').post('/navigation/header/items', { label: 'Bad', href: 'javascript:alert(1)' }).expect(422);

      await as('editor').patch(`/navigation/items/${child.body.data.id}`, { isVisible: false }).expect(200);
      const publicHeader = (await pub('/site').expect(200)).body.data.menus.header;
      expect(publicHeader[0].children.map((c: { label: string }) => c.label)).not.toContain('Careers');

      const topIds = header.items.map((i: { id: string }) => i.id);
      const reordered = [...topIds.slice(1), topIds[0]];
      await as('editor').put('/navigation/header/order', { ids: reordered }).expect(200);
      expect((await pub('/site').expect(200)).body.data.menus.header.at(-1).label).toBe('Company');

      await as('editor').delete(`/navigation/items/${company.id}`).expect(204);
      expect(await prisma.navItem.count({ where: { parentId: company.id } })).toBe(0);

      await flushWebhooks();
      expect(tagsSent()).toContain('navigation');
    });
  });

  describe('settings', () => {
    it('updates fields and replaces the phone list', async () => {
      const res = await as('owner')
        .patch('/settings', {
          tagline: 'New tagline',
          phones: [{ display: '+880 1700-000000', e164: '+8801700000000' }],
        })
        .expect(200);
      expect(res.body.data.tagline).toBe('New tagline');
      expect(res.body.data.phones.map((p: { e164: string }) => p.e164)).toEqual(['+8801700000000']);
      expect((await pub('/site').expect(200)).body.data.settings.phones).toHaveLength(1);

      const bad = await as('owner')
        .patch('/settings', { phones: [{ display: 'x', e164: '0170' }], countryCode: 'bangladesh' })
        .expect(422);
      expect(bad.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual([
        'countryCode',
        'phones.0.e164',
      ]);

      const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'settings.update' } });
      expect(audit.changes).toMatchObject({ tagline: { to: 'New tagline' } });
    });
  });

  describe('catalog', () => {
    it('runs a category through draft → published with gallery and styles', async () => {
      const cover = await prisma.mediaAsset.findFirstOrThrow();
      const created = await as('editor')
        .post('/catalog/categories', {
          slug: 'swimwear',
          name: 'Swimwear',
          shortName: 'Swim',
          tagline: 'Sun-ready.',
          description: 'Recycled swim fabrics.',
          coverId: cover.id,
          fabrics: ['Recycled nylon'],
          finishes: ['Chlorine resistant'],
          moq: '1,000 pcs per style',
          leadTime: '60 days',
          sizes: 'XS–XL',
          galleryIds: [cover.id],
        })
        .expect(201);
      const id = created.body.data.id;
      expect(created.body.data).toMatchObject({
        status: 'DRAFT',
        position: 12,
        gallery: [{ id: cover.id }],
        styles: [],
      });
      await pub('/catalog/categories/swimwear').expect(404);

      const style = await as('editor')
        .post(`/catalog/categories/${id}/styles`, {
          name: 'Bikini set',
          imageId: cover.id,
          fabric: 'Recycled nylon',
          detail: 'Lined',
          status: 'PUBLISHED',
        })
        .expect(201);
      await as('editor')
        .post(`/catalog/categories/${id}/styles`, { name: 'Draft style', imageId: cover.id, fabric: 'f', detail: 'd' })
        .expect(201);

      // An update that leaves the banner out keeps it.
      const published = await as('editor').patch(`/catalog/categories/${id}`, { status: 'PUBLISHED' }).expect(200);
      expect(published.body.data.cover).toMatchObject({ id: cover.id });
      const page = (await pub('/catalog/categories/swimwear').expect(200)).body.data;
      expect(page).toMatchObject({ index: 13, total: 13, next: { slug: 't-shirts-polo-shirts' }, cover: { id: cover.id } });
      expect(page.styles.map((s: { name: string }) => s.name)).toEqual(['Bikini set']);

      // Duplicate slug.
      expect(
        (await as('editor').patch(`/catalog/categories/${id}`, { slug: 'denim-jeans' }).expect(422)).body.error
          .details[0].path,
      ).toBe('slug');

      // Gallery replace, style edit and delete.
      const other = await prisma.mediaAsset.findFirstOrThrow({ where: { id: { not: cover.id } } });
      const gallery = await as('editor')
        .put(`/catalog/categories/${id}/gallery`, { mediaIds: [other.id, cover.id] })
        .expect(200);
      expect(gallery.body.data.gallery.map((g: { id: string }) => g.id)).toEqual([other.id, cover.id]);
      await as('editor').patch(`/catalog/styles/${style.body.data.id}`, { detail: 'Fully lined' }).expect(200);
      await as('editor').delete(`/catalog/styles/${style.body.data.id}`).expect(204);

      // Banner: change it, then remove it (null); the public page then has no cover. An unknown image is refused.
      await as('editor').patch(`/catalog/categories/${id}`, { coverId: other.id }).expect(200);
      expect((await pub('/catalog/categories/swimwear').expect(200)).body.data.cover).toMatchObject({ id: other.id });
      const removed = await as('editor').patch(`/catalog/categories/${id}`, { coverId: null }).expect(200);
      expect(removed.body.data.cover).toBeNull();
      expect((await pub('/catalog/categories/swimwear').expect(200)).body.data.cover).toBeNull();
      expect(
        (await pub('/catalog/categories').expect(200)).body.data.find((c: { slug: string }) => c.slug === 'swimwear').cover,
      ).toBeNull();
      await as('editor').patch(`/catalog/categories/${id}`, { coverId: '0190d0a0-0000-7000-8000-000000000009' }).expect(422);

      await as('editor').delete(`/catalog/categories/${id}`).expect(204);
      await pub('/catalog/categories/swimwear').expect(404);
      expect(await prisma.mediaAsset.count({ where: { id: cover.id } })).toBe(1); // images stay in the library

      await flushWebhooks();
      expect(tagsSent()).toEqual(expect.arrayContaining(['catalog', 'category:swimwear', 'sitemap']));
    });

    it('reorders categories and styles', async () => {
      const cats = (await as('editor').get('/catalog/categories').expect(200)).body.data;
      const ids = cats.map((c: { id: string }) => c.id);
      await as('editor')
        .put('/catalog/categories/order', { ids: [ids[11], ...ids.slice(0, 11)] })
        .expect(200);
      expect((await pub('/catalog/categories').expect(200)).body.data[0].slug).toBe('fashion-casual-wear');

      const denim = await as('editor')
        .get(`/catalog/categories/${cats.find((c: { slug: string }) => c.slug === 'denim-jeans').id}`)
        .expect(200);
      const styleIds = denim.body.data.styles.map((s: { id: string }) => s.id).reverse();
      const res = await as('editor')
        .put(`/catalog/categories/${denim.body.data.id}/styles/order`, { ids: styleIds })
        .expect(200);
      expect(res.body.data.map((s: { id: string }) => s.id)).toEqual(styleIds);
    });
  });

  describe('website cache webhook', () => {
    it('signs every webhook with HMAC-SHA256 over the body', async () => {
      const id = (await as('editor').get('/values').expect(200)).body.data[0].id;
      await as('editor').patch(`/values/${id}`, { title: 'Quality first' }).expect(200);
      await flushWebhooks();

      expect(webhooks.length).toBeGreaterThan(0);
      for (const hook of webhooks) {
        const expected = `sha256=${createHmac('sha256', SECRET).update(hook.body).digest('hex')}`;
        expect(hook.signature).toBe(expected);
        expect(JSON.parse(hook.body)).toMatchObject({ tags: expect.any(Array), issuedAt: expect.any(String) });
      }
      const status = await as('editor').get('/revalidation').expect(200);
      expect(status.body.data).toMatchObject({ configured: true, lastFailure: null });
    });

    it('refreshes every tag on request', async () => {
      await as('editor').post('/revalidation').expect(200);
      expect(tagsSent()).toEqual(
        expect.arrayContaining(['settings', 'navigation', 'catalog', 'services', 'team', 'sitemap']),
      );
      expect(await prisma.auditLog.count({ where: { action: 'website.revalidate_all' } })).toBe(1);
    });
  });
});
