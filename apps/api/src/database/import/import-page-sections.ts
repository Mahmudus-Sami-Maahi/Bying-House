import type { PrismaClient } from '../../generated/prisma/client.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { mapImages } from '../../modules/pages/section-fields.js';
import { SCHEMA_VERSION, sectionDataSchema, sectionType } from '../../modules/pages/section-types.js';
import type { Db } from '../db-client.js';
import { seedReferenceData } from '../seed/reference-seed.js';
import { DRAFT_PAGES, PAGE_IMAGES, PAGE_SECTIONS, type SectionSnapshot } from './page-sections.snapshot.js';
import { assignMediaFolders } from '../../modules/media/media-folders.js';

export interface SectionImportResult {
  pagesFilled: string[];
  pagesSkipped: string[];
  sections: number;
  mediaCreated: number;
}

/**
 * Turns the page copy that used to live in the website's code into page
 * sections (Phase 8, design §10.3).
 *
 * - Only fills pages that have **no** sections yet; a page with sections is
 *   skipped, so admin edits are never overwritten. Safe to run again.
 * - Every section is validated by its type's schema before anything is written.
 * - Images are matched to existing media assets by URL, or created as
 *   EXTERNAL assets.
 * - Filled pages are published (except DRAFT_PAGES), so the site looks the
 *   same after the import.
 */
export async function importPageSections(prisma: PrismaClient, now: Date = new Date()): Promise<SectionImportResult> {
  const prepared = prepareSnapshot();
  return prisma.$transaction(
    async (tx) => {
      await seedReferenceData(tx, now);
      const result = await writeSections(tx, prepared, now);
      // The images now used by page sections belong to the Pages section of the admin.
      await assignMediaFolders(tx);
      if (result.pagesFilled.length > 0) {
        await tx.auditLog.create({
          data: { action: 'content.import_sections', entityType: 'system', changes: { ...result } },
        });
      }
      return result;
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
}

/** Validates the snapshot with image keys swapped for placeholder ids; throws listing every problem. */
export function prepareSnapshot(): Record<string, SectionSnapshot[]> {
  const problems: string[] = [];
  const placeholder = '00000000-0000-4000-8000-000000000000';
  for (const [slug, sections] of Object.entries(PAGE_SECTIONS)) {
    const keys = new Set<string>();
    for (const section of sections) {
      const where = `${slug} › ${section.key}`;
      if (keys.has(section.key)) problems.push(`${where}: duplicate key`);
      keys.add(section.key);
      const definition = sectionType(section.type);
      if (!definition) {
        problems.push(`${where}: unknown type "${section.type}"`);
        continue;
      }
      const withIds = mapImages(definition.fields, section.data, (key) => {
        if (!PAGE_IMAGES[key]) problems.push(`${where}: unknown image "${key}"`);
        return placeholder;
      });
      const parsed = sectionDataSchema(section.type)!.safeParse(withIds);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) problems.push(`${where}.${issue.path.join('.')}: ${issue.message}`);
      }
    }
  }
  if (problems.length > 0) throw new Error(`Invalid page-section snapshot, nothing was imported:\n${problems.join('\n')}`);
  return PAGE_SECTIONS;
}

async function writeSections(
  db: Db,
  snapshot: Record<string, SectionSnapshot[]>,
  now: Date,
): Promise<SectionImportResult> {
  const result: SectionImportResult = { pagesFilled: [], pagesSkipped: [], sections: 0, mediaCreated: 0 };
  const mediaIds = new Map<string, string>();

  const mediaFor = async (key: string): Promise<string> => {
    const cached = mediaIds.get(key);
    if (cached) return cached;
    const image = PAGE_IMAGES[key];
    const existing = await db.mediaAsset.findFirst({
      where: { externalUrl: image.url, deletedAt: null },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    const id =
      existing?.id ??
      (
        await db.mediaAsset.create({
          data: { source: 'EXTERNAL', externalUrl: image.url, altText: image.alt },
          select: { id: true },
        })
      ).id;
    if (!existing) result.mediaCreated += 1;
    mediaIds.set(key, id);
    return id;
  };

  for (const [slug, sections] of Object.entries(snapshot)) {
    const page = await db.page.findUnique({ where: { slug }, include: { _count: { select: { sections: true } } } });
    if (!page) throw new Error(`Page "${slug}" does not exist (the reference seed should have created it)`);
    if (page._count.sections > 0) {
      result.pagesSkipped.push(slug);
      continue;
    }

    for (const [position, section] of sections.entries()) {
      const definition = sectionType(section.type)!;
      // Resolve image keys one by one (mapImages is synchronous).
      const keys = new Map<string, string>();
      mapImages(definition.fields, section.data, (key) => keys.set(key, key));
      for (const key of keys.keys()) keys.set(key, await mediaFor(key));
      const data = sectionDataSchema(section.type)!.parse(
        mapImages(definition.fields, section.data, (key) => keys.get(key)!),
      );
      await db.pageSection.create({
        data: {
          pageId: page.id,
          key: section.key,
          type: section.type,
          position,
          data: data as Prisma.InputJsonObject,
          schemaVersion: SCHEMA_VERSION,
        },
      });
      result.sections += 1;
    }

    if (!DRAFT_PAGES.has(slug)) {
      await db.page.update({
        where: { id: page.id },
        data: { status: 'PUBLISHED', publishedAt: page.publishedAt ?? now },
      });
    }
    result.pagesFilled.push(slug);
  }
  return result;
}
