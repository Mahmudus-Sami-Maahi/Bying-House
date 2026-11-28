import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import sharp from 'sharp';
import request from 'supertest';
import { importPageSections } from '../src/database/import/import-page-sections.js';
import { importWebContent } from '../src/database/import/import-web-content.js';
import { webContentSnapshot } from '../src/database/import/web-content.snapshot.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { MediaService } from '../src/modules/media/media.service.js';
import { createTestUsers, PASSWORDS, type TestUsers } from './utils/auth-fixtures.js';
import { createTestApp } from './utils/create-test-app.js';
import { createTestPrismaClient, truncateAllTables } from './utils/test-database.js';

const png = (width = 64, height = 48) =>
  sharp({ create: { width, height, channels: 3, background: { r: 30, g: 90, b: 160 } } })
    .png()
    .toBuffer();

/**
 * Phase 9: uploads through the image pipeline, the media library, where-used,
 * safe deletion with restore and purge, and serving the stored files.
 */
describe('Media library (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaClient;
  let users: TestUsers;
  let mediaRoot: string;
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
      upload: (file: Buffer | null, alt: string | null, filename = 'photo.png') => {
        const req = http().post('/api/v1/admin/media').set(auth);
        if (alt !== null) req.field('alt', alt);
        return file ? req.attach('file', file, filename) : req;
      },
    };
  };
  const storedFiles = async () => (await readdir(mediaRoot, { recursive: true })).filter((f) => f.endsWith('.webp')).length;
  const uploaded = async () => (await as('editor').upload(await png(), 'Blue test swatch').expect(201)).body.data;

  beforeAll(async () => {
    mediaRoot = await mkdtemp(join(tmpdir(), 'mmf-e2e-media-'));
    prisma = createTestPrismaClient();
    app = await createTestApp({ env: { MEDIA_ROOT: mediaRoot } });
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
    await rm(mediaRoot, { recursive: true, force: true });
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
  });

  it('uploads an image as WebP, records it and serves the file', async () => {
    const res = await as('editor').upload(await png(640, 480), 'Factory floor in Gazipur', 'C:\\fakepath\\floor.png').expect(201);
    const item = res.body.data;
    expect(item).toMatchObject({
      source: 'UPLOAD',
      mimeType: 'image/webp',
      width: 640,
      height: 480,
      alt: 'Factory floor in Gazipur',
      originalFilename: 'floor.png',
      uploadedBy: { id: users.editor.id },
    });
    expect(item.url).toMatch(/^\/media\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.webp$/);

    const file = await http().get(`/api/v1/public${item.url}`).expect(200);
    expect(file.headers['content-type']).toBe('image/webp');
    expect(file.headers['cache-control']).toContain('immutable');
    expect(file.headers['x-content-type-options']).toBe('nosniff');
    expect(Number(file.headers['content-length'])).toBe(item.sizeBytes);

    await http().get('/api/v1/public/media/2026/11/0190d0a0-0000-7000-8000-000000000000.webp').expect(404);
    await http().get('/api/v1/public/media/2026/11/..%2F..%2Fsecret.webp').expect(422);

    const audit = await prisma.auditLog.findFirst({ where: { action: 'media.upload', entityId: item.id } });
    expect(audit).not.toBeNull();
  });

  it('refuses missing alt text, wrong file types and files over 10 MB', async () => {
    const before = await storedFiles();
    const noAlt = await as('editor').upload(await png(), null).expect(422);
    expect(noAlt.body.error.details[0].path).toBe('alt');
    await as('editor').upload(null, 'No file').expect(415);
    await as('editor').upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'Logo', 'logo.png').expect(415);
    await as('editor').upload(Buffer.from('%PDF-1.7 tech pack'), 'Tech pack', 'pack.jpg').expect(415);
    const big = Buffer.concat([await png(), Buffer.alloc(10 * 1024 * 1024)]);
    await as('editor').upload(big, 'Too big').expect(413);
    // Nothing was stored for the refused files.
    expect(await storedFiles()).toBe(before);
  });

  it('applies permissions: uploading needs media.write, listing content.write', async () => {
    await as('sales').upload(await png(), 'Nope').expect(403);
    await as('sales').get('/media').expect(403);
    await http().post('/api/v1/admin/media').expect(401);
  });

  it('lists, searches and edits alt text', async () => {
    const item = await uploaded();
    const list = await as('editor').get('/media?source=UPLOAD&q=swatch').expect(200);
    expect(list.body.data.map((m: { id: string }) => m.id)).toEqual([item.id]);
    await as('editor').patch(`/media/${item.id}`, { alt: '' }).expect(422);
    const updated = await as('editor').patch(`/media/${item.id}`, { alt: 'Indigo swatch' }).expect(200);
    expect(updated.body.data.alt).toBe('Indigo swatch');
  });

  it('keeps each image in one admin section: upload into it, list only it, move it', async () => {
    const upload = (folder?: string) => {
      const req = http().post('/api/v1/admin/media').set({ Authorization: `Bearer ${tokens.editor}` }).field('alt', 'Portrait of the MD');
      if (folder) req.field('folder', folder);
      return req;
    };
    const portrait = (await upload('team').attach('file', await png(), 'md.png').expect(201)).body.data;
    expect(portrait.folder).toBe('team');
    const plain = (await upload().attach('file', await png(), 'plain.png').expect(201)).body.data;
    expect(plain.folder).toBe('general');
    await upload('everywhere').attach('file', await png(), 'bad.png').expect(422);

    const teamImages = (await as('editor').get('/media?folder=team').expect(200)).body.data.map((m: { id: string }) => m.id);
    expect(teamImages).toEqual([portrait.id]);
    const catalog = (await as('editor').get('/media?folder=catalog&pageSize=100').expect(200)).body.data as { id: string; folder: string }[];
    expect(catalog.every((m) => m.folder === 'catalog')).toBe(true);
    expect(catalog.map((m) => m.id)).not.toContain(portrait.id);

    const moved = await as('editor').patch(`/media/${plain.id}`, { folder: 'sustainability' }).expect(200);
    expect(moved.body.data).toMatchObject({ folder: 'sustainability', alt: 'Portrait of the MD' });
    await as('editor').patch(`/media/${plain.id}`, { folder: 'nowhere' }).expect(422);
    await as('editor').patch(`/media/${plain.id}`, {}).expect(422);
    await as('editor').get('/media?folder=nowhere').expect(422);
  });

  it('sorts the imported images into the sections that use them', async () => {
    const folderOf = async (id: string | null) => (id ? (await prisma.mediaAsset.findUniqueOrThrow({ where: { id } })).folder : null);
    const style = await prisma.productStyle.findFirstOrThrow();
    expect(await folderOf(style.imageId)).toBe('catalog');
    const pillar = await prisma.sustainabilityPillar.findFirst({ where: { imageId: { not: null } } });
    if (pillar) expect(await folderOf(pillar.imageId)).toBe('sustainability');
    const about = await prisma.page.findUniqueOrThrow({ where: { slug: 'about' } });
    const story = await prisma.pageSection.findFirstOrThrow({ where: { pageId: about.id, key: 'story' } });
    const storyImage = (story.data as { image: string }).image;
    // An image used by a category too counts as catalog (the more specific place).
    expect(['pages', 'catalog']).toContain(await folderOf(storyImage));
    const sections = await prisma.mediaAsset.groupBy({ by: ['folder'], _count: true });
    expect(sections.map((s) => s.folder)).toEqual(expect.arrayContaining(['catalog', 'pages']));
  });

  it('blocks deleting an image while it is used, and says where', async () => {
    const item = await uploaded();
    const about = await prisma.page.findUniqueOrThrow({ where: { slug: 'about' } });
    const story = await prisma.pageSection.findFirstOrThrow({ where: { pageId: about.id, key: 'story' } });
    await as('editor')
      .patch(`/sections/${story.id}`, { data: { ...(story.data as object), image: item.id } })
      .expect(200);
    await as('editor').patch(`/pages/${about.id}`, { ogImageId: item.id }).expect(200);

    const usage = await as('editor').get(`/media/${item.id}/usage`).expect(200);
    expect(usage.body.data.map((u: { kind: string }) => u.kind).sort()).toEqual(['page_og_image', 'page_section']);
    const blocked = await as('editor').delete(`/media/${item.id}`).expect(409);
    expect(blocked.body.error.code).toBe('MEDIA_IN_USE');
    expect(blocked.body.error.details).toHaveLength(2);

    // An imported (external) image used by the catalog is protected the same way.
    const cover = await prisma.productCategory.findFirstOrThrow({ where: { coverId: { not: null } }, select: { coverId: true } });
    const coverUsage = await as('editor').get(`/media/${cover.coverId}/usage`).expect(200);
    expect(coverUsage.body.data.some((u: { kind: string }) => u.kind === 'category_cover')).toBe(true);
    await as('editor').delete(`/media/${cover.coverId}`).expect(409);
  });

  it('shows one image with its details', async () => {
    const item = await uploaded();
    const one = await as('editor').get(`/media/${item.id}`).expect(200);
    expect(one.body.data).toMatchObject({ id: item.id, alt: 'Blue test swatch', source: 'UPLOAD', deletedAt: null });
    await as('editor').get('/media/01a1ff2d-0000-7000-8000-000000000000').expect(404);
    await as('sales').get(`/media/${item.id}`).expect(403);
  });

  it('"delete anyway" removes the image from every place, hides sections that need it, then deletes it', async () => {
    const item = await uploaded();
    const about = await prisma.page.findUniqueOrThrow({ where: { slug: 'about' } });
    const story = await prisma.pageSection.findFirstOrThrow({ where: { pageId: about.id, key: 'story' } });
    await as('editor')
      .patch(`/sections/${story.id}`, { data: { ...(story.data as object), image: item.id } })
      .expect(200);
    await as('editor').patch(`/pages/${about.id}`, { ogImageId: item.id }).expect(200);
    const category = await prisma.productCategory.findFirstOrThrow({ include: { gallery: { orderBy: { position: 'asc' } } } });
    const galleryBefore = category.gallery.map((g) => g.mediaId);
    await as('editor').put(`/catalog/categories/${category.id}/gallery`, { mediaIds: [...galleryBefore, item.id] }).expect(200);
    await as('owner').put('/site-blocks/intro', { data: { logo: item.id } }).expect(200);
    expect((await as('editor').get(`/media/${item.id}/usage`).expect(200)).body.data).toHaveLength(4);

    // The intro screen is a site block: an Editor (no settings.manage) is refused and nothing changes.
    const forbidden = await as('editor').post(`/media/${item.id}/delete-everywhere`).expect(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');
    expect((await as('editor').get(`/media/${item.id}/usage`).expect(200)).body.data).toHaveLength(4);

    const res = await as('owner').post(`/media/${item.id}/delete-everywhere`).expect(200);
    expect(res.body.data).toEqual({ removedFrom: 4, hiddenSections: 1 });

    expect((await as('owner').get(`/media/${item.id}/usage`).expect(200)).body.data).toEqual([]);
    expect((await as('owner').get(`/media/${item.id}`).expect(200)).body.data.deletedAt).not.toBeNull();
    const storyAfter = await prisma.pageSection.findUniqueOrThrow({ where: { id: story.id } });
    expect(storyAfter).toMatchObject({ isVisible: false });
    expect((storyAfter.data as { image: unknown }).image).toBeNull();
    expect((await prisma.page.findUniqueOrThrow({ where: { id: about.id } })).ogImageId).toBeNull();
    const galleryAfter = await prisma.categoryGalleryImage.findMany({ where: { categoryId: category.id }, orderBy: { position: 'asc' } });
    expect(galleryAfter.map((g) => g.mediaId)).toEqual(galleryBefore);
    expect((await as('owner').get('/site-blocks/intro').expect(200)).body.data.data.logo).toBeNull();
    // The public page leaves the hidden section out.
    const page = await http().get('/api/v1/public/pages/about').expect(200);
    expect(page.body.data.sections.map((s: { key: string }) => s.key)).not.toContain('story');

    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'media.delete_everywhere', entityId: item.id } });
    expect(audit.changes).toMatchObject({ hiddenSections: 1 });
    expect((audit.changes as { removedFrom: string[] }).removedFrom).toHaveLength(4);
  });

  it('refuses "delete anyway" for a style photo, and for an image already deleted', async () => {
    const item = await uploaded();
    const category = await prisma.productCategory.findFirstOrThrow();
    await as('editor')
      .post(`/catalog/categories/${category.id}/styles`, { name: 'Photo test', imageId: item.id, fabric: 'Cotton', detail: 'd' })
      .expect(201);
    const refused = await as('owner').post(`/media/${item.id}/delete-everywhere`).expect(409);
    expect(refused.body.error.code).toBe('MEDIA_STYLE_PHOTO');
    expect((await as('owner').get(`/media/${item.id}`).expect(200)).body.data.deletedAt).toBeNull();

    const unused = await uploaded();
    await as('editor').delete(`/media/${unused.id}`).expect(204);
    await as('owner').post(`/media/${unused.id}/delete-everywhere`).expect(404);
  });

  it('soft-deletes an unused image, can restore it, and purges it after 7 days', async () => {
    const item = await uploaded();
    const stored = await storedFiles();
    await as('editor').delete(`/media/${item.id}`).expect(204);
    await http().get(`/api/v1/public${item.url}`).expect(404);
    const pickers = await as('editor').get('/media?source=UPLOAD').expect(200);
    expect(pickers.body.data).toEqual([]);
    const deleted = await as('editor').get('/media?deleted=true').expect(200);
    expect(deleted.body.data.map((m: { id: string }) => m.id)).toEqual([item.id]);

    await as('editor').post(`/media/${item.id}/restore`).expect(200);
    await http().get(`/api/v1/public${item.url}`).expect(200);

    await as('editor').delete(`/media/${item.id}`).expect(204);
    const media = app.get(MediaService);
    expect(await media.purgeDeleted()).toEqual({ purged: 0, failed: 0 }); // too recent
    await prisma.mediaAsset.update({ where: { id: item.id }, data: { deletedAt: new Date(Date.now() - 8 * 86_400_000) } });
    expect(await media.purgeDeleted()).toEqual({ purged: 1, failed: 0 });
    expect(await prisma.mediaAsset.findUnique({ where: { id: item.id } })).toBeNull();
    expect(await storedFiles()).toBe(stored - 1);
  });

  it('copies only external images from allowed hosts', async () => {
    const item = await uploaded();
    const already = await as('editor').post(`/media/${item.id}/copy`).expect(409);
    expect(already.body.error.code).toBe('NOT_EXTERNAL');
    const other = await prisma.mediaAsset.create({
      data: { source: 'EXTERNAL', externalUrl: 'https://example.com/photo.jpg', altText: 'Elsewhere' },
    });
    const refused = await as('editor').post(`/media/${other.id}/copy`).expect(422);
    expect(refused.body.error.code).toBe('HOST_NOT_ALLOWED');
  });

  it('reports storage in the readiness check', async () => {
    const res = await http().get('/api/health/ready').expect(200);
    expect(res.body.info.storage.status).toBe('up');
  });
});
