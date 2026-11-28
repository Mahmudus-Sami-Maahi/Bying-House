import { z } from 'zod';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { Db } from '../db-client.js';
import { seedReferenceData } from '../seed/reference-seed.js';
import {
  webContentSnapshotSchema,
  type ParsedWebContentSnapshot,
  type SnapshotNavItem,
} from './web-content.schema.js';
import { assignMediaFolders } from '../../modules/media/media-folders.js';

/** Thrown when the database already holds site content; the import never overwrites. */
export class ContentAlreadyImportedError extends Error {
  constructor(readonly nonEmptyTables: string[]) {
    super(
      `Content import refused: the database already has content (${nonEmptyTables.join(', ')}). ` +
        'The import only runs on an empty database, so admin edits are never overwritten.',
    );
    this.name = 'ContentAlreadyImportedError';
  }
}

export interface ImportResult {
  media: number;
  navItems: number;
  pagesUpdated: number;
  categories: number;
  galleryImages: number;
  styles: number;
  services: number;
  testimonials: number;
  stats: number;
  certifications: number;
  markets: number;
  processSteps: number;
  qualitySteps: number;
  capabilities: number;
  sustainabilityPillars: number;
  values: number;
  teamMembers: number;
}

/**
 * One-time import of the website's current content (Phase 4, design §6.4).
 *
 * - Validates the snapshot before writing anything.
 * - Runs in ONE transaction: either everything is imported or nothing is.
 * - Creates missing reference data first (roles, menus, page rows).
 * - Refuses to run when any content table already has rows.
 * - Imported content is PUBLISHED, so the live site looks the same after cutover.
 * - Unsplash photos become EXTERNAL media assets.
 */
export async function importWebContent(
  prisma: PrismaClient,
  input: unknown,
  now: Date = new Date(),
): Promise<ImportResult> {
  const parsed = webContentSnapshotSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(
      `Invalid content snapshot, nothing was imported:\n${z.prettifyError(parsed.error)}`,
    );
  }
  const snapshot = parsed.data;

  return prisma.$transaction(
    async (tx) => {
      await assertNoContent(tx);
      await seedReferenceData(tx, now);
      const result = await writeContent(tx, snapshot, now);
      // Each imported image belongs to the admin section of the place that uses it.
      await assignMediaFolders(tx);
      await tx.auditLog.create({
        data: {
          action: 'content.import',
          entityType: 'system',
          changes: { ...result },
        },
      });
      return result;
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
}

async function assertNoContent(db: Db): Promise<void> {
  const counts: Record<string, number> = {
    site_settings: await db.siteSettings.count(),
    media_asset: await db.mediaAsset.count(),
    nav_item: await db.navItem.count(),
    product_category: await db.productCategory.count(),
    service: await db.service.count(),
    testimonial: await db.testimonial.count(),
    stat: await db.stat.count(),
    certification: await db.certification.count(),
    market: await db.market.count(),
    process_step: await db.processStep.count(),
    quality_step: await db.qualityStep.count(),
    manufacturing_capability: await db.manufacturingCapability.count(),
    sustainability_pillar: await db.sustainabilityPillar.count(),
    company_value: await db.companyValue.count(),
    team_member: await db.teamMember.count(),
  };
  const nonEmpty = Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([table]) => table);
  if (nonEmpty.length > 0) throw new ContentAlreadyImportedError(nonEmpty);
}

async function writeContent(
  db: Db,
  s: ParsedWebContentSnapshot,
  now: Date,
): Promise<ImportResult> {
  const published = { status: 'PUBLISHED' as const, publishedAt: now };

  // Media: one EXTERNAL asset per referenced image.
  const imageKeys = Object.keys(s.images);
  const media = await db.mediaAsset.createManyAndReturn({
    data: imageKeys.map((key) => ({
      source: 'EXTERNAL' as const,
      externalUrl: s.images[key].url,
      altText: s.images[key].alt,
    })),
    select: { id: true, externalUrl: true },
  });
  const idByUrl = new Map(media.map((m) => [m.externalUrl, m.id]));
  const mediaId = (key: string): string => {
    const id = idByUrl.get(s.images[key]?.url);
    if (!id) throw new Error(`Image "${key}" was not imported`);
    return id;
  };

  // Settings (singleton) + phones.
  const { phones, ...settings } = s.settings;
  await db.siteSettings.create({
    data: {
      id: 1,
      ...settings,
      phones: {
        create: phones.map((phone, position) => ({ ...phone, position })),
      },
    },
  });

  // Navigation.
  let navItems = 0;
  for (const [menuKey, items] of Object.entries(s.navigation)) {
    const menu = await db.navMenu.findUnique({
      where: { key: menuKey },
      select: { id: true },
    });
    if (!menu) throw new Error(`Navigation menu "${menuKey}" does not exist`);
    navItems += await createNavItems(db, menu.id, null, items);
  }

  // Page SEO (rows come from the reference seed).
  for (const page of s.pages) {
    await db.page.update({
      where: { slug: page.slug },
      data: {
        title: page.title,
        seoTitle: page.seoTitle ?? null,
        seoDescription: page.seoDescription,
        ogImageId: page.ogImage ? mediaId(page.ogImage) : null,
      },
    });
  }

  // Catalog.
  let galleryImages = 0;
  let styles = 0;
  for (const [position, c] of s.categories.entries()) {
    await db.productCategory.create({
      data: {
        slug: c.slug,
        name: c.name,
        shortName: c.shortName,
        tagline: c.tagline,
        description: c.description,
        coverId: mediaId(c.cover),
        fabrics: c.fabrics,
        finishes: c.finishes,
        moq: c.moq,
        leadTime: c.leadTime,
        sizes: c.sizes,
        seoTitle: c.seoTitle,
        seoDescription: c.seoDescription,
        position,
        ...published,
        gallery: {
          create: c.gallery.map((ref, i) => ({
            mediaId: mediaId(ref),
            position: i,
          })),
        },
        styles: {
          create: c.styles.map((style, i) => ({
            name: style.name,
            imageId: mediaId(style.image),
            fabric: style.fabric,
            detail: style.detail,
            position: i,
            ...published,
          })),
        },
      },
    });
    galleryImages += c.gallery.length;
    styles += c.styles.length;
  }

  // Shared collections. `position` is the index in the snapshot.
  const ordered = <T>(items: T[]) =>
    items.map((item, position) => ({ ...item, position, ...published }));

  const services = await db.service.createMany({ data: ordered(s.services) });
  const testimonials = await db.testimonial.createMany({
    data: ordered(s.testimonials),
  });
  const stats = await db.stat.createMany({
    data: (['HEADLINE', 'CAPACITY'] as const).flatMap((group) =>
      ordered(s.stats.filter((stat) => stat.group === group)),
    ),
  });
  const certifications = await db.certification.createMany({
    data: ordered(s.certifications),
  });
  const markets = await db.market.createMany({
    data: ordered(s.markets.map((name) => ({ name }))),
  });
  const processSteps = await db.processStep.createMany({
    data: ordered(s.processSteps),
  });
  const qualitySteps = await db.qualityStep.createMany({
    data: ordered(s.qualitySteps),
  });
  const capabilities = await db.manufacturingCapability.createMany({
    data: ordered(s.capabilities),
  });
  const sustainabilityPillars = await db.sustainabilityPillar.createMany({
    data: ordered(
      s.sustainabilityPillars.map(({ image, ...pillar }) => ({
        ...pillar,
        imageId: mediaId(image),
      })),
    ),
  });
  const values = await db.companyValue.createMany({ data: ordered(s.values) });
  const teamMembers = await db.teamMember.createMany({ data: ordered(s.team) });

  return {
    media: media.length,
    navItems,
    pagesUpdated: s.pages.length,
    categories: s.categories.length,
    galleryImages,
    styles,
    services: services.count,
    testimonials: testimonials.count,
    stats: stats.count,
    certifications: certifications.count,
    markets: markets.count,
    processSteps: processSteps.count,
    qualitySteps: qualitySteps.count,
    capabilities: capabilities.count,
    sustainabilityPillars: sustainabilityPillars.count,
    values: values.count,
    teamMembers: teamMembers.count,
  };
}

async function createNavItems(
  db: Db,
  menuId: string,
  parentId: string | null,
  items: SnapshotNavItem[],
): Promise<number> {
  let created = 0;
  for (const [position, item] of items.entries()) {
    const row = await db.navItem.create({
      data: {
        menuId,
        parentId,
        label: item.label,
        href: item.href ?? null,
        description: item.description ?? null,
        position,
      },
      select: { id: true },
    });
    created += 1;
    if (item.children?.length)
      created += await createNavItems(db, menuId, row.id, item.children);
  }
  return created;
}
