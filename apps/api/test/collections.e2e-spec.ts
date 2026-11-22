import { z } from 'zod';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { importWebContent } from '../src/database/import/import-web-content.js';
import { webContentSnapshot } from '../src/database/import/web-content.snapshot.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { COLLECTIONS } from '../src/modules/collections/collections.definitions.js';
import { adminClient, publicClient, signInAll, type Who } from './utils/admin-client.js';
import { createTestUsers } from './utils/auth-fixtures.js';
import { createTestApp } from './utils/create-test-app.js';
import { createTestPrismaClient, truncateAllTables } from './utils/test-database.js';

const EDITED = 'Edited by the e2e test';

type Item = Record<string, unknown> & { id: string; status: string; position: number };

/**
 * Phase 13: every shared collection (services, testimonials, stats, certifications, markets,
 * process and quality steps, capabilities, sustainability pillars, values, team) through the
 * same lifecycle, built from its definition: the endpoints are generated, so each one is
 * exercised rather than trusting that one example covers the rest.
 */
describe('Shared collections, one by one (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let tokens: Record<Who, string>;

  const as = (who: Who) => adminClient(app, tokens[who]);
  const pub = () => publicClient(app);

  beforeAll(async () => {
    prisma = createTestPrismaClient();
    app = await createTestApp();
    await truncateAllTables(prisma);
    await importWebContent(prisma, webContentSnapshot);
    tokens = await signInAll(app, await createTestUsers(prisma));
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  describe.each(COLLECTIONS.map((c) => [c.key, c] as const))('%s', (key, def) => {
    const editable = Object.keys(def.fields.shape);
    const scopeField = def.positionScope?.field;
    /** `?group=…` for collections ordered within a group (stats), else nothing. */
    const scopeQuery = (item: Item) => (scopeField ? `?${scopeField}=${String(item[scopeField])}` : '');

    /** A valid new item: the editable fields of an imported one, with unique fields made unique. */
    const newBody = (template: Item, suffix: string): Record<string, unknown> => {
      const body = Object.fromEntries(editable.map((field) => [field, template[field]]));
      for (const field of def.uniqueFields ?? []) {
        body[field] = field === 'slug' ? `${String(template[field])}-${suffix}` : `${String(template[field])} ${suffix}`;
      }
      return body;
    };

    it('creates a draft at the end, edits one field without resetting the others, publishes, reorders and deletes', async () => {
      const list = (await as('editor').get(`/${key}`).expect(200)).body.data as Item[];
      expect(list.length, `the import should provide ${key}`).toBeGreaterThan(0);
      const template = list[0];

      // Create: a draft, last in its list (or group).
      const created = (await as('editor').post(`/${key}`, newBody(template, 'e2e')).expect(201)).body.data as Item;
      const scope = (await as('editor').get(`/${key}${scopeQuery(created)}`).expect(200)).body.data as Item[];
      expect(created).toMatchObject({ status: 'DRAFT', publishedAt: null, position: scope.length - 1 });
      expect((await as('editor').get(`/${key}/${created.id}`).expect(200)).body.data.id).toBe(created.id);

      // Drafts stay off the website.
      const publicIds = async () => ((await pub()(`/${key}${scopeQuery(created)}`).expect(200)).body.data as Item[]).map((i) => i.id);
      expect(await publicIds()).not.toContain(created.id);

      const published = (await as('editor').patch(`/${key}/${created.id}`, { status: 'PUBLISHED' }).expect(200)).body.data as Item;
      expect(published.publishedAt).not.toBeNull();
      expect(await publicIds()).toContain(created.id);

      // Phase 12 (A2): a PATCH of one field leaves every other field, and the status, as they were.
      // The longest free-text field (not a short one such as a stat's prefix, nor a unique name).
      const textField = editable
        .filter((f) => typeof template[f] === 'string' && !(def.uniqueFields ?? []).includes(f))
        // Only fields that accept free text (not ids, e-mail addresses or icon keys).
        .filter((f) => z.safeParse(def.fields.shape[f], EDITED).success)
        .sort((a, b) => String(template[b]).length - String(template[a]).length)[0];
      if (textField) {
        const edited = (await as('editor').patch(`/${key}/${created.id}`, { [textField]: EDITED }).expect(200)).body
          .data as Item;
        expect(edited[textField]).toBe(EDITED);
        expect(edited.status).toBe('PUBLISHED');
        for (const field of editable.filter((f) => f !== textField)) expect(edited[field], field).toEqual(published[field]);
      }

      // Reorder: the new item first.
      const ids = ((await as('editor').get(`/${key}${scopeQuery(created)}`).expect(200)).body.data as Item[]).map((i) => i.id);
      const reordered = [created.id, ...ids.filter((id) => id !== created.id)];
      const orderBody = scopeField ? { [scopeField]: created[scopeField], ids: reordered } : { ids: reordered };
      const after = (await as('editor').put(`/${key}/order`, orderBody).expect(200)).body.data as Item[];
      expect(after.map((i) => i.id)).toEqual(reordered);
      expect((await publicIds())[0]).toBe(created.id);

      await as('editor').delete(`/${key}/${created.id}`).expect(204);
      await as('editor').get(`/${key}/${created.id}`).expect(404);
      expect(await publicIds()).not.toContain(created.id);
    });

    it('validates the body and the id, and keeps Sales out', async () => {
      const bad = await as('editor').post(`/${key}`, { unexpected: 'field' }).expect(422);
      expect(bad.body.error.code).toBe('VALIDATION_FAILED');
      await as('editor').patch(`/${key}/not-a-uuid`, { status: 'DRAFT' }).expect(422);
      await as('editor').get(`/${key}/01a1ff2d-0000-7000-8000-000000000000`).expect(404);
      await as('sales').get(`/${key}`).expect(403);
    });

    if (def.uniqueFields?.length) {
      it(`refuses a duplicate ${def.uniqueFields.join(', ')} on that field`, async () => {
        const template = ((await as('editor').get(`/${key}`).expect(200)).body.data as Item[])[0];
        const duplicate = Object.fromEntries(editable.map((field) => [field, template[field]]));
        const res = await as('editor').post(`/${key}`, duplicate).expect(422);
        expect(res.body.error.details[0].path).toBe(def.uniqueFields![0]);
      });
    }
  });
});
