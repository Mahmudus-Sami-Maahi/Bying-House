import type { PrismaClient } from '../src/generated/prisma/client.js';
import {
  ContentAlreadyImportedError,
  importWebContent,
} from '../src/database/import/import-web-content.js';
import { webContentSnapshot } from '../src/database/import/web-content.snapshot.js';
import { seedReferenceData } from '../src/database/seed/reference-seed.js';
import {
  SYSTEM_MENUS,
  SYSTEM_PAGES,
} from '../src/database/seed/reference-data.js';
import {
  ALL_PERMISSIONS,
  DEFAULT_ROLES,
} from '../src/modules/access-control/permissions.js';
import {
  createTestPrismaClient,
  expectConstraintViolation,
  truncateAllTables,
} from './utils/test-database.js';

/**
 * Phase 4: schema, constraints, reference seed and content import against a
 * real PostgreSQL (migrations applied by test/global-setup.ts).
 */
describe('Database schema, seed and content import (e2e)', () => {
  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = createTestPrismaClient();
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    await truncateAllTables(prisma);
  });

  describe('migrations', () => {
    it('has every committed migration applied and none failed', async () => {
      const rows = await prisma.$queryRaw<
        {
          migration_name: string;
          finished_at: Date | null;
          rolled_back_at: Date | null;
        }[]
      >`
        SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations ORDER BY migration_name`;
      expect(rows.map((r) => r.migration_name)).toContain(
        '20261117000000_init',
      );
      expect(
        rows.every((r) => r.finished_at !== null && r.rolled_back_at === null),
      ).toBe(true);
    });
  });

  describe('reference seed', () => {
    it('creates the default roles, menus and page rows', async () => {
      const result = await seedReferenceData(prisma);
      expect(result).toEqual({
        rolesCreated: DEFAULT_ROLES.length,
        menusCreated: SYSTEM_MENUS.length,
        pagesCreated: SYSTEM_PAGES.length,
      });

      const owner = await prisma.role.findUniqueOrThrow({
        where: { key: 'OWNER' },
      });
      expect([...owner.permissions].sort()).toEqual(
        [...ALL_PERMISSIONS].sort(),
      );
      const sales = await prisma.role.findUniqueOrThrow({
        where: { key: 'SALES' },
      });
      expect(sales.permissions).toEqual(['inquiries.read', 'inquiries.manage']);

      const home = await prisma.page.findUniqueOrThrow({
        where: { slug: 'home' },
      });
      expect(home).toMatchObject({ path: '/', status: 'PUBLISHED' });
      expect(home.publishedAt).toBeInstanceOf(Date);
    });

    it('is idempotent and never overwrites existing rows', async () => {
      await seedReferenceData(prisma);
      await prisma.role.update({
        where: { key: 'EDITOR' },
        data: { permissions: ['content.write'] },
      });
      await prisma.page.update({
        where: { slug: 'about' },
        data: { title: 'Edited in admin' },
      });

      const second = await seedReferenceData(prisma);
      expect(second).toEqual({
        rolesCreated: 0,
        menusCreated: 0,
        pagesCreated: 0,
      });
      expect(
        (await prisma.role.findUniqueOrThrow({ where: { key: 'EDITOR' } }))
          .permissions,
      ).toEqual(['content.write']);
      expect(
        (await prisma.page.findUniqueOrThrow({ where: { slug: 'about' } }))
          .title,
      ).toBe('Edited in admin');
      expect(await prisma.role.count()).toBe(DEFAULT_ROLES.length);
    });

    it('recreates only what is missing', async () => {
      await seedReferenceData(prisma);
      await prisma.page.delete({ where: { slug: 'contact' } });
      expect(await seedReferenceData(prisma)).toEqual({
        rolesCreated: 0,
        menusCreated: 0,
        pagesCreated: 1,
      });
    });
  });

  describe('content import', () => {
    it('imports the whole website snapshot as published content', async () => {
      const result = await importWebContent(prisma, webContentSnapshot);
      const s = webContentSnapshot;

      expect(result).toMatchObject({
        media: Object.keys(s.images).length,
        categories: s.categories.length,
        styles: s.categories.reduce((n, c) => n + c.styles.length, 0),
        galleryImages: s.categories.reduce((n, c) => n + c.gallery.length, 0),
        services: s.services.length,
        testimonials: s.testimonials.length,
        stats: s.stats.length,
        markets: s.markets.length,
        teamMembers: 1,
      });

      // Counts in the database match the result.
      expect(
        await prisma.mediaAsset.count({ where: { source: 'EXTERNAL' } }),
      ).toBe(result.media);
      expect(
        await prisma.productStyle.count({ where: { status: 'PUBLISHED' } }),
      ).toBe(result.styles);
      expect(
        await prisma.service.count({ where: { status: 'PUBLISHED' } }),
      ).toBe(result.services);

      // Reference data was created by the import.
      expect(await prisma.role.count()).toBe(DEFAULT_ROLES.length);

      // An audit entry records the import.
      const audit = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'content.import' },
      });
      expect(audit.adminUserId).toBeNull();
    });

    it('keeps order, structure and references', async () => {
      await importWebContent(prisma, webContentSnapshot);

      const categories = await prisma.productCategory.findMany({
        orderBy: { position: 'asc' },
        include: {
          cover: true,
          styles: { orderBy: { position: 'asc' } },
          gallery: { orderBy: { position: 'asc' } },
        },
      });
      expect(categories.map((c) => c.slug)).toEqual(
        webContentSnapshot.categories.map((c) => c.slug),
      );
      const denim = categories.find((c) => c.slug === 'denim-jeans')!;
      expect(denim.styles.map((st) => st.name)).toEqual(
        webContentSnapshot.categories
          .find((c) => c.slug === 'denim-jeans')!
          .styles.map((st) => st.name),
      );
      expect(denim.cover?.externalUrl).toMatch(
        /^https:\/\/images\.unsplash\.com\/photo-/,
      );
      expect(denim.fabrics.length).toBeGreaterThan(0);

      const header = await prisma.navMenu.findUniqueOrThrow({
        where: { key: 'header' },
        include: {
          items: {
            where: { parentId: null },
            orderBy: { position: 'asc' },
            include: { children: { orderBy: { position: 'asc' } } },
          },
        },
      });
      expect(header.items[0]).toMatchObject({ label: 'Company', href: null });
      expect(header.items[0].children.map((c) => c.href)).toEqual([
        '/about',
        '/managing-director',
        '/sustainability',
        '/partnerships',
      ]);

      const settings = await prisma.siteSettings.findUniqueOrThrow({
        where: { id: 1 },
        include: { phones: { orderBy: { position: 'asc' } } },
      });
      expect(settings.countryCode).toBe('BD');
      expect(settings.phones.map((p) => p.e164)).toEqual([
        '+8801712803762',
        '+8801612803762',
      ]);

      const headline = await prisma.stat.findMany({
        where: { group: 'HEADLINE' },
        orderBy: { position: 'asc' },
      });
      expect(headline[1]).toMatchObject({ suffix: 'M+', decimals: 1 });
      expect(headline[1].value.toString()).toBe('2.5');

      const md = await prisma.teamMember.findFirstOrThrow({
        where: { isFeatured: true },
      });
      expect(md.jobTitle).toBe('Managing Director');

      const about = await prisma.page.findUniqueOrThrow({
        where: { slug: 'about' },
        include: { ogImage: true },
      });
      expect(about.seoDescription).toMatch(/garments buying house/);
      expect(about.ogImage?.source).toBe('EXTERNAL');
    });

    it('refuses to run twice and leaves existing content untouched', async () => {
      await importWebContent(prisma, webContentSnapshot);
      await prisma.service.updateMany({
        where: { position: 0 },
        data: { title: 'Edited in admin' },
      });

      await expect(
        importWebContent(prisma, webContentSnapshot),
      ).rejects.toBeInstanceOf(ContentAlreadyImportedError);
      expect(await prisma.service.count()).toBe(
        webContentSnapshot.services.length,
      );
      expect(
        (await prisma.service.findFirstOrThrow({ where: { position: 0 } }))
          .title,
      ).toBe('Edited in admin');
    });

    it('rejects an invalid snapshot before writing anything', async () => {
      const broken = {
        ...webContentSnapshot,
        categories: [
          { ...webContentSnapshot.categories[0], cover: 'doesNotExist' },
        ],
      };
      await expect(importWebContent(prisma, broken)).rejects.toThrow(
        /unknown image "doesNotExist"/,
      );
      expect(await prisma.role.count()).toBe(0);
    });

    it('rolls back everything when a write fails halfway', async () => {
      // Valid snapshot, but two categories share a slug: fails on the second insert,
      // after media, settings and navigation were already written in the transaction.
      const duplicate = {
        ...webContentSnapshot,
        categories: [
          webContentSnapshot.categories[0],
          webContentSnapshot.categories[0],
        ],
      };
      await expect(importWebContent(prisma, duplicate)).rejects.toThrow();
      expect(await prisma.mediaAsset.count()).toBe(0);
      expect(await prisma.siteSettings.count()).toBe(0);
      expect(await prisma.navItem.count()).toBe(0);
      expect(await prisma.role.count()).toBe(0);
    });
  });

  describe('constraints', () => {
    beforeEach(async () => {
      await importWebContent(prisma, webContentSnapshot);
    });

    it('allows only one site settings row', async () => {
      await expectConstraintViolation(
        prisma.$executeRaw`INSERT INTO site_settings (id, site_name, short_name, legal_name, tagline, description, primary_email, address_line1, city, country, country_code, default_seo_title, default_seo_description, updated_at)
          VALUES (2, 'x', 'x', 'x', 'x', 'x', 'a@b.co', 'x', 'x', 'x', 'BD', 'x', 'x', now())`,
        'site_settings_singleton_chk',
      );
    });

    it('blocks deleting an image that is still in use', async () => {
      const category = await prisma.productCategory.findFirstOrThrow({ where: { coverId: { not: null } } });
      await expectConstraintViolation(
        prisma.mediaAsset.delete({ where: { id: category.coverId! } }),
        /product_category_cover_id_fkey|Foreign key constraint/,
      );
    });

    it('cascades a category delete to its styles and gallery, but keeps the images', async () => {
      const category = await prisma.productCategory.findFirstOrThrow({
        where: { slug: 'kidswear' },
      });
      const mediaBefore = await prisma.mediaAsset.count();
      await prisma.productCategory.delete({ where: { id: category.id } });
      expect(
        await prisma.productStyle.count({ where: { categoryId: category.id } }),
      ).toBe(0);
      expect(
        await prisma.categoryGalleryImage.count({
          where: { categoryId: category.id },
        }),
      ).toBe(0);
      expect(await prisma.mediaAsset.count()).toBe(mediaBefore);
    });

    it('requires the right fields for each media source', async () => {
      await expectConstraintViolation(
        prisma.mediaAsset.create({ data: { source: 'EXTERNAL' } }),
        'media_asset_source_chk',
      );
      await expectConstraintViolation(
        prisma.mediaAsset.create({
          data: { source: 'UPLOAD', externalUrl: 'https://example.com/a.jpg' },
        }),
        'media_asset_source_chk',
      );
      await expectConstraintViolation(
        prisma.mediaAsset.create({
          data: {
            source: 'EXTERNAL',
            externalUrl: 'http://insecure.example.com/a.jpg',
          },
        }),
        'media_asset_external_url_https_chk',
      );
    });

    it('enforces unique positions, including top-level menu items', async () => {
      const style = await prisma.productStyle.findFirstOrThrow({
        where: { position: 1 },
      });
      await expectConstraintViolation(
        prisma.productStyle.update({
          where: { id: style.id },
          data: { position: 0 },
        }),
        /Unique constraint|product_style_category_id_position_key/,
      );

      const menu = await prisma.navMenu.findUniqueOrThrow({
        where: { key: 'footer_company' },
      });
      await expectConstraintViolation(
        prisma.navItem.create({
          data: {
            menuId: menu.id,
            label: 'Duplicate',
            href: '/x',
            position: 0,
          },
        }),
        /Unique constraint|nav_item_menu_id_parent_id_position_key/,
      );
    });

    it('rejects malformed slugs, keys and links', async () => {
      await expectConstraintViolation(
        prisma.service.updateMany({
          where: { position: 0 },
          data: { slug: 'Bad Slug' },
        }),
        'service_slug_format_chk',
      );
      await expectConstraintViolation(
        prisma.service.updateMany({
          where: { position: 0 },
          data: { iconKey: 'SearchCheck' },
        }),
        'service_icon_key_format_chk',
      );
      const menu = await prisma.navMenu.findUniqueOrThrow({
        where: { key: 'header' },
      });
      await expectConstraintViolation(
        prisma.navItem.create({
          data: {
            menuId: menu.id,
            label: 'Bad',
            href: 'javascript:alert(1)',
            position: 99,
          },
        }),
        'nav_item_href_chk',
      );
      const page = await prisma.page.findFirstOrThrow();
      await expectConstraintViolation(
        prisma.pageSection.create({
          data: {
            pageId: page.id,
            key: 'hero',
            type: 'hero',
            position: 0,
            data: [],
          },
        }),
        'page_section_data_object_chk',
      );
    });

    it('requires published_at for published content', async () => {
      await expectConstraintViolation(
        prisma.testimonial.create({
          data: {
            quote: 'q',
            authorRole: 'r',
            company: 'c',
            position: 99,
            status: 'PUBLISHED',
          },
        }),
        'testimonial_published_at_chk',
      );
    });

    it('stores admin emails in lowercase only', async () => {
      const role = await prisma.role.findUniqueOrThrow({
        where: { key: 'OWNER' },
      });
      await expectConstraintViolation(
        prisma.adminUser.create({
          data: {
            email: 'Owner@Example.com',
            name: 'Owner',
            passwordHash: 'x',
            roleId: role.id,
          },
        }),
        'admin_user_email_lowercase_chk',
      );
    });

    it('deletes notes and queued emails with an inquiry, and keeps inquiries when a category is deleted', async () => {
      const category = await prisma.productCategory.findFirstOrThrow({
        where: { slug: 'sweaters' },
      });
      const inquiry = await prisma.inquiry.create({
        data: {
          type: 'QUOTATION',
          name: 'Buyer',
          email: 'buyer@example.com',
          message: 'Hello',
          consentAt: new Date(),
          consentTextVersion: '2026-11',
          categoryId: category.id,
          categorySnapshot: category.name,
          notes: { create: { body: 'Called back' } },
          emails: {
            create: {
              kind: 'INQUIRY_NOTIFICATION',
              toAddresses: ['sales@example.com'],
              subject: 'New inquiry',
              payload: {},
            },
          },
        },
      });

      await prisma.productCategory.delete({ where: { id: category.id } });
      const kept = await prisma.inquiry.findUniqueOrThrow({
        where: { id: inquiry.id },
      });
      expect(kept.categoryId).toBeNull();
      expect(kept.categorySnapshot).toBe('Sweaters');

      await prisma.inquiry.delete({ where: { id: inquiry.id } });
      expect(await prisma.inquiryNote.count()).toBe(0);
      expect(await prisma.emailOutbox.count()).toBe(0);
    });

    it('generates time-ordered UUIDv7 primary keys', async () => {
      const ids = (
        await prisma.market.findMany({
          orderBy: { position: 'asc' },
          select: { id: true },
        })
      ).map((m) => m.id);
      for (const id of ids)
        expect(id).toMatch(
          /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
        );
    });
  });
});
