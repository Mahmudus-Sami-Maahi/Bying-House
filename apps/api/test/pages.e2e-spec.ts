import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { importPageSections } from '../src/database/import/import-page-sections.js';
import { PAGE_SECTIONS } from '../src/database/import/page-sections.snapshot.js';
import { importWebContent } from '../src/database/import/import-web-content.js';
import { webContentSnapshot } from '../src/database/import/web-content.snapshot.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { RevalidationService } from '../src/infrastructure/revalidation/revalidation.service.js';
import { createTestUsers, PASSWORDS, type TestUsers } from './utils/auth-fixtures.js';
import { createTestApp } from './utils/create-test-app.js';
import { createTestPrismaClient, truncateAllTables } from './utils/test-database.js';

const SECRET = 'test-only-revalidate-secret-0000000000000000';
const MISSING_ID = '0190d0a0-0000-7000-8000-00000000dead';

/**
 * Phase 8: pages made of ordered, typed sections — the section import, the
 * admin editing endpoints, validation per section type, publishing, and the
 * public page endpoint.
 */
describe('Pages and sections (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let users: TestUsers;
  let hookServer: Server;
  const tags: string[] = [];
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
  const pageBySlug = async (slug: string) => {
    const list = await as('editor').get('/pages').expect(200);
    const summary = (list.body.data as { id: string; slug: string }[]).find((p) => p.slug === slug)!;
    return (await as('editor').get(`/pages/${summary.id}`).expect(200)).body.data as {
      id: string;
      sections: { id: string; key: string; type: string; data: Record<string, unknown>; isVisible: boolean }[];
    };
  };

  beforeAll(async () => {
    hookServer = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk: Buffer) => (body += chunk.toString()));
      req.on('end', () => {
        tags.push(...(JSON.parse(body) as { tags: string[] }).tags);
        res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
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
    await importPageSections(prisma);
    users = await createTestUsers(prisma);
    for (const who of ['owner', 'editor', 'sales'] as const) {
      const res = await http()
        .post('/api/v1/admin/auth/login')
        .send({ email: users[who].email, password: PASSWORDS[who] })
        .expect(200);
      tokens[who] = res.body.data.token;
    }
    tags.length = 0;
  });

  describe('section import', () => {
    it('fills every page once, publishes them, and keeps the privacy page a draft', async () => {
      const again = await importPageSections(prisma);
      expect(again.pagesFilled).toEqual([]);
      expect(again.pagesSkipped.sort()).toEqual(Object.keys(PAGE_SECTIONS).sort());

      const total = Object.values(PAGE_SECTIONS).reduce((n, s) => n + s.length, 0);
      expect(await prisma.pageSection.count()).toBe(total);
      expect(await prisma.page.count({ where: { status: 'DRAFT' } })).toBe(1);
      await pub('/pages/privacy').expect(404);
    });

    it('serves a page in section order with images resolved, in one request', async () => {
      const res = await pub('/pages/home').expect(200);
      const page = res.body.data;
      expect(page.sections.map((s: { key: string }) => s.key)).toEqual(PAGE_SECTIONS.home.map((s) => s.key));
      const hero = page.sections[0];
      expect(hero.type).toBe('hero');
      expect(hero.data.slides[0].image).toMatchObject({ url: expect.stringContaining('images.unsplash.com'), alt: expect.any(String) });
      expect(page.seoTitle).toContain('MetaMax Fashions');

      const list = await pub('/pages').expect(200);
      expect(list.body.data.map((p: { slug: string }) => p.slug)).not.toContain('privacy');
    });
  });

  describe('permissions', () => {
    it('lets content editors in, keeps others out', async () => {
      await http().get('/api/v1/admin/pages').expect(401);
      await as('sales').get('/pages').expect(403);
      const types = await as('editor').get('/section-types').expect(200);
      expect(types.body.data.find((t: { type: string }) => t.type === 'hero').fields.length).toBeGreaterThan(5);
    });
  });

  describe('editing sections', () => {
    it('adds a section after another, validates it, hides, reorders and deletes it', async () => {
      const about = await pageBySlug('about');
      const story = about.sections.find((s) => s.key === 'story')!;

      // Validation per type, with paths the admin form can place.
      const invalid = await as('editor')
        .post(`/pages/${about.id}/sections`, {
          type: 'numbered_cards',
          data: { title: '', items: [{ title: 'A', body: '' }], linkHref: 'javascript:alert(1)' },
        })
        .expect(422);
      const paths = invalid.body.error.details.map((d: { path: string }) => d.path);
      expect(paths).toEqual(expect.arrayContaining(['data.title', 'data.items.0.body', 'data.linkHref']));

      await as('editor').post(`/pages/${about.id}/sections`, { type: 'carousel', data: {} }).expect(422);
      const badImage = await as('editor')
        .post(`/pages/${about.id}/sections`, { type: 'cta', data: { title: 'T', description: 'D', image: MISSING_ID } })
        .expect(422);
      expect(badImage.body.error.details[0].path).toBe('data.image');

      const created = await as('editor')
        .post(`/pages/${about.id}/sections`, {
          type: 'statement',
          afterId: story.id,
          data: { title: 'Added in a test.', text: 'Hello.' },
        })
        .expect(201);
      expect(created.body.data.key).toBe('statement');
      await as('editor')
        .post(`/pages/${about.id}/sections`, { type: 'statement', key: 'statement', data: { title: 'T', text: 'x' } })
        .expect(422);

      let keys = (await pub('/pages/about').expect(200)).body.data.sections.map((s: { key: string }) => s.key);
      expect(keys.slice(0, 3)).toEqual(['hero', 'story', 'statement']);

      await as('editor').patch(`/sections/${created.body.data.id}`, { isVisible: false }).expect(200);
      keys = (await pub('/pages/about').expect(200)).body.data.sections.map((s: { key: string }) => s.key);
      expect(keys).not.toContain('statement');

      const current = (await pageBySlug('about')).sections.map((s) => s.id);
      await as('editor').put(`/pages/${about.id}/sections/order`, { ids: current.slice(1) }).expect(409);
      const reversed = [...current].reverse();
      const reordered = await as('editor').put(`/pages/${about.id}/sections/order`, { ids: reversed }).expect(200);
      expect(reordered.body.data.map((s: { id: string }) => s.id)).toEqual(reversed);

      await as('editor').delete(`/sections/${created.body.data.id}`).expect(204);
      await as('editor').delete(`/sections/${created.body.data.id}`).expect(404);

      await app.get(RevalidationService).flush();
      expect(tags).toContain('page:about');
      const audit = await prisma.auditLog.findMany({ where: { action: { startsWith: 'page.section.' } }, select: { action: true } });
      expect(audit.map((a) => a.action).sort()).toEqual(
        ['page.section.create', 'page.section.delete', 'page.section.reorder', 'page.section.update'].sort(),
      );
    });

    it('updates section data with defaults filled and unknown fields dropped', async () => {
      const home = await pageBySlug('home');
      const hero = home.sections.find((s) => s.key === 'hero')!;
      const res = await as('editor')
        .patch(`/sections/${hero.id}`, { data: { ...hero.data, title: 'New title', surprise: 'dropped', scrollCue: undefined } })
        .expect(200);
      expect(res.body.data.data.title).toBe('New title');
      expect(res.body.data.data).not.toHaveProperty('surprise');
      expect(res.body.data.data.scrollCue).toBe(false);
      expect((await pub('/pages/home').expect(200)).body.data.sections[0].data.title).toBe('New title');
    });

    it('skips a stored section whose data no longer validates instead of failing the page', async () => {
      const page = await prisma.page.findUniqueOrThrow({ where: { slug: 'contact' } });
      await prisma.pageSection.create({
        data: { pageId: page.id, key: 'broken', type: 'hero', position: 99, data: { title: 42 } },
      });
      await prisma.pageSection.create({
        data: { pageId: page.id, key: 'future', type: 'not_yet_known', position: 100, data: {} },
      });
      const keys = (await pub('/pages/contact').expect(200)).body.data.sections.map((s: { key: string }) => s.key);
      expect(keys).toEqual(['hero', 'inquiry', 'map']);
    });
  });

  describe('pages', () => {
    it('updates SEO fields and checks the sharing image', async () => {
      const about = await pageBySlug('about');
      await as('editor').patch(`/pages/${about.id}`, { ogImageId: MISSING_ID }).expect(422);
      const res = await as('editor')
        .patch(`/pages/${about.id}`, { seoTitle: 'About MetaMax', seoDescription: '' })
        .expect(200);
      expect(res.body.data).toMatchObject({ seoTitle: 'About MetaMax', seoDescription: null });
    });

    it('publishes and unpublishes with content.publish only', async () => {
      const privacy = await pageBySlug('privacy');
      await as('sales').post(`/pages/${privacy.id}/publish`).expect(403);
      await as('editor').post(`/pages/${privacy.id}/publish`).expect(200);
      await pub('/pages/privacy').expect(200);
      await as('editor').post(`/pages/${privacy.id}/unpublish`).expect(200);
      await pub('/pages/privacy').expect(404);
      await app.get(RevalidationService).flush();
      expect(tags).toEqual(expect.arrayContaining(['page:privacy', 'sitemap']));
    });
  });
});
