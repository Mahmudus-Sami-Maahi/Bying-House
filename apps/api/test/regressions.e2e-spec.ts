import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { importPageSections } from '../src/database/import/import-page-sections.js';
import { importWebContent } from '../src/database/import/import-web-content.js';
import { webContentSnapshot } from '../src/database/import/web-content.snapshot.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { createCategorySchema } from '../src/modules/catalog/catalog.schemas.js';
import { PERMISSIONS } from '../src/modules/access-control/permissions.js';
import { adminClient, signInAll, type Who } from './utils/admin-client.js';
import { createTestUsers, PASSWORDS } from './utils/auth-fixtures.js';
import { createTestApp } from './utils/create-test-app.js';
import { createTestPrismaClient, truncateAllTables } from './utils/test-database.js';

/**
 * Phase 13: end-to-end regression tests for the Phase 12 security fixes that were only
 * unit-tested so far (docs/backend/12-security.md):
 * - A2 partial updates (PATCH) must not reset other fields;
 * - A3 publishing needs content.publish on every route, not only the publish endpoints;
 * - A5 change-password is limited to 5 wrong current passwords per 15 minutes.
 */
describe('Phase 12 regressions (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let tokens: Record<Who, string>;
  const as = (who: Who) => adminClient(app, tokens[who]);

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

  describe('A3: publishing needs content.publish everywhere', () => {
    /** The Editor role without content.publish (roles live in the database; changes apply at once). */
    const removePublish = () =>
      prisma.role.update({
        where: { key: 'EDITOR' },
        data: { permissions: [PERMISSIONS.CONTENT_WRITE, PERMISSIONS.CATALOG_WRITE, PERMISSIONS.MEDIA_WRITE] },
      });

    it('lets a writer create drafts and save without a status change, and refuses every status change', async () => {
      await removePublish();
      const writer = as('editor');

      // Collections: create.
      const body = { slug: 'writer-draft', iconKey: 'factory', title: 'Writer draft', body: 'b', points: [] };
      expect((await writer.post('/services', { ...body, status: 'PUBLISHED' }).expect(403)).body.error.code).toBe('FORBIDDEN');
      const draft = (await writer.post('/services', body).expect(201)).body.data;
      expect(draft.status).toBe('DRAFT');

      // Collections: update. The admin forms always send the status, unchanged.
      const live = (await writer.get('/services').expect(200)).body.data.find((s: { status: string }) => s.status === 'PUBLISHED');
      await writer.patch(`/services/${live.id}`, { title: 'Renamed', status: 'PUBLISHED' }).expect(200);
      await writer.patch(`/services/${live.id}`, { status: 'DRAFT' }).expect(403);
      await writer.patch(`/services/${draft.id}`, { status: 'PUBLISHED' }).expect(403);
      await writer.patch(`/services/${live.id}`, { status: 'ARCHIVED' }).expect(403);

      // Catalog categories and styles.
      const category = (await writer.get('/catalog/categories').expect(200)).body.data[0];
      const full = (await writer.get(`/catalog/categories/${category.id}`).expect(200)).body.data;
      const newCategory = { ...pickCategory(full), slug: 'writer-category', name: 'Writer category' };
      await writer.post('/catalog/categories', { ...newCategory, status: 'PUBLISHED' }).expect(403);
      await writer.post('/catalog/categories', newCategory).expect(201);
      await writer.patch(`/catalog/categories/${category.id}`, { status: 'DRAFT' }).expect(403);
      await writer.patch(`/catalog/categories/${category.id}`, { tagline: 'Still published' }).expect(200);
      expect((await writer.get(`/catalog/categories/${category.id}`).expect(200)).body.data.status).toBe('PUBLISHED');
      await writer.patch(`/catalog/styles/${full.styles[0].id}`, { status: 'DRAFT' }).expect(403);

      // Pages use their own publish endpoints.
      const privacy = await prisma.page.findUniqueOrThrow({ where: { slug: 'privacy' } });
      await writer.post(`/pages/${privacy.id}/publish`).expect(403);

      // Nothing above reached the website.
      expect((await prisma.service.findUniqueOrThrow({ where: { id: live.id } })).status).toBe('PUBLISHED');
      expect((await prisma.page.findUniqueOrThrow({ where: { id: privacy.id } })).status).toBe('DRAFT');
    });

    it('still lets an Editor with content.publish publish from the same routes', async () => {
      const created = await as('editor')
        .post('/services', { slug: 'editor-live', iconKey: 'factory', title: 'Live', body: 'b', points: [], status: 'PUBLISHED' })
        .expect(201);
      expect(created.body.data.status).toBe('PUBLISHED');
    });
  });

  describe('A2: PATCH changes only the fields sent', () => {
    it('keeps status, defaults and other fields of a category, a style and a stat', async () => {
      const category = (await as('editor').get('/catalog/categories').expect(200)).body.data[0];
      const before = (await as('editor').get(`/catalog/categories/${category.id}`).expect(200)).body.data;
      const after = (await as('editor').patch(`/catalog/categories/${category.id}`, { tagline: 'Only this changes' }).expect(200)).body.data;
      expect(after).toMatchObject({ status: before.status, moq: before.moq, fabrics: before.fabrics, leadTime: before.leadTime });
      expect(after.cover?.id ?? null).toBe(before.cover?.id ?? null);

      const style = before.styles[0];
      const styleAfter = (await as('editor').patch(`/catalog/styles/${style.id}`, { detail: 'New detail' }).expect(200)).body.data;
      expect(styleAfter).toMatchObject({ status: style.status, fabric: style.fabric, name: style.name });
      expect(styleAfter.image.id).toBe(style.image.id);

      const stat = (await as('editor').get('/stats').expect(200)).body.data.find((s: { decimals: number }) => s.decimals > 0);
      if (stat) {
        const statAfter = (await as('editor').patch(`/stats/${stat.id}`, { label: 'Relabelled' }).expect(200)).body.data;
        expect(statAfter).toMatchObject({ decimals: stat.decimals, prefix: stat.prefix, suffix: stat.suffix, status: stat.status });
      }
    });

    it('refuses an empty PATCH instead of saving nothing silently', async () => {
      const category = (await as('editor').get('/catalog/categories').expect(200)).body.data[0];
      await as('editor').patch(`/catalog/categories/${category.id}`, {}).expect(422);
    });
  });

  describe('A5: change-password attempt limit', () => {
    it('answers 429 with Retry-After after 5 wrong current passwords, even for the right one', async () => {
      const change = (currentPassword: string) =>
        request(app.getHttpServer())
          .post('/api/v1/admin/auth/change-password')
          .set({ Authorization: `Bearer ${tokens.editor}` })
          .send({ currentPassword, newPassword: 'a brand new passphrase 2026' });

      for (let i = 0; i < 5; i += 1) {
        expect((await change(`wrong guess ${i}`).expect(422)).body.error.code).toBe('WRONG_CURRENT_PASSWORD');
      }
      const blocked = await change(PASSWORDS.editor).expect(429);
      expect(blocked.body.error.code).toBe('TOO_MANY_ATTEMPTS');
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);

      // The limit is per admin: the Owner is not affected.
      await request(app.getHttpServer())
        .post('/api/v1/admin/auth/change-password')
        .set({ Authorization: `Bearer ${tokens.owner}` })
        .send({ currentPassword: 'wrong', newPassword: 'another new passphrase 2026' })
        .expect(422);
    });
  });
});

/** The editable fields of a category (what the create endpoint accepts besides status and gallery). */
function pickCategory(source: Record<string, unknown>): Record<string, unknown> {
  const keys = Object.keys(createCategorySchema.shape).filter((k) => k !== 'status' && k !== 'galleryIds');
  return Object.fromEntries(keys.map((k) => [k, source[k]]));
}
