import { Injectable, Logger } from '@nestjs/common';
import { applyOrder, nextPosition } from '../../common/content/ordering.js';
import { NotFoundError, ValidationFailedError, type ErrorDetail } from '../../common/errors/app-error.js';
import type { Db } from '../../database/db-client.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { RevalidationService, TAGS } from '../../infrastructure/revalidation/revalidation.service.js';
import { AuditService, diffChanges } from '../audit/audit.service.js';
import { mediaSelect, type MediaView } from '../media/media-view.js';
import { MediaService } from '../media/media.service.js';
import type {
  CreateSectionBody,
  PageSummary,
  PageView,
  PublicPageView,
  SectionView,
  UpdatePageBody,
  UpdateSectionBody,
} from './pages.schemas.js';
import { imageRefs, mapImages } from './section-fields.js';
import { SCHEMA_VERSION, SECTION_TYPES, sectionDataSchema, sectionType } from './section-types.js';

const pageInclude = {
  ogImage: { select: mediaSelect },
  sections: { orderBy: { position: 'asc' } },
} satisfies Prisma.PageInclude;

type PageRow = Prisma.PageGetPayload<{ include: typeof pageInclude }>;
type SectionRow = PageRow['sections'][number];

/**
 * Pages and their ordered, typed sections (design §10.3). Pages are fixed (one
 * per public route, created by the reference seed); their SEO fields, status
 * and sections are editable. Every write refreshes the page's cache tag.
 */
@Injectable()
export class PagesService {
  private readonly logger = new Logger(PagesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly audit: AuditService,
    private readonly revalidation: RevalidationService,
  ) {}

  sectionTypes() {
    return SECTION_TYPES;
  }

  // --- Admin: pages ------------------------------------------------------------------

  async listPages(): Promise<PageSummary[]> {
    const rows = await this.prisma.page.findMany({
      orderBy: { path: 'asc' },
      include: { _count: { select: { sections: true } } },
    });
    return rows.map(({ _count, seoTitle: _t, seoDescription: _d, ogImageId: _o, ...row }) => ({
      ...row,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      sectionCount: _count.sections,
    }));
  }

  async getPage(id: string): Promise<PageView> {
    const row = await this.prisma.page.findUnique({ where: { id }, include: pageInclude });
    if (!row) throw new NotFoundError('Page not found.');
    return this.pageView(row);
  }

  async updatePage(id: string, body: UpdatePageBody): Promise<PageView> {
    if (body.ogImageId) await this.media.assertExists([body.ogImageId], 'ogImageId');
    const row = await this.prisma.$transaction(async (tx) => {
      const before = await tx.page.findUnique({ where: { id } });
      if (!before) throw new NotFoundError('Page not found.');
      const row = await tx.page.update({ where: { id }, data: body, include: pageInclude });
      const changes = diffChanges(before as unknown as Record<string, unknown>, body);
      if (Object.keys(changes).length > 0) {
        await this.audit.record({ action: 'page.update', entityType: 'page', entityId: id, changes }, tx);
      }
      return row;
    });
    // The sitemap leaves out pages hidden from search engines (noIndex).
    this.revalidation.notify(body.noIndex === undefined ? [TAGS.page(row.slug)] : [TAGS.page(row.slug), TAGS.sitemap]);
    return this.pageView(row);
  }

  /** Publishing makes the page (and its visible sections) public; unpublishing hides it (404). */
  async setPublished(id: string, published: boolean): Promise<PageView> {
    const row = await this.prisma.$transaction(async (tx) => {
      const before = await tx.page.findUnique({ where: { id } });
      if (!before) throw new NotFoundError('Page not found.');
      const status = published ? 'PUBLISHED' : 'DRAFT';
      const row = await tx.page.update({
        where: { id },
        data: { status, publishedAt: published ? (before.publishedAt ?? new Date()) : before.publishedAt },
        include: pageInclude,
      });
      if (before.status !== status) {
        await this.audit.record(
          {
            action: published ? 'page.publish' : 'page.unpublish',
            entityType: 'page',
            entityId: id,
            changes: { status: { from: before.status, to: status } },
          },
          tx,
        );
      }
      return row;
    });
    this.revalidation.notify([TAGS.page(row.slug), TAGS.sitemap]);
    return this.pageView(row);
  }

  // --- Admin: sections -----------------------------------------------------------------

  async createSection(pageId: string, body: CreateSectionBody): Promise<SectionView> {
    const data = this.validateData(body.type, body.data);
    await this.assertImages(body.type, data);

    const { page, section } = await this.prisma.$transaction(async (tx) => {
      const page = await tx.page.findUnique({
        where: { id: pageId },
        include: { sections: { select: { id: true, key: true }, orderBy: { position: 'asc' } } },
      });
      if (!page) throw new NotFoundError('Page not found.');
      if (body.afterId && !page.sections.some((s) => s.id === body.afterId)) {
        throw new ValidationFailedError([{ path: 'afterId', message: 'This section is not on the page.' }]);
      }
      const key = body.key ?? freeKey(body.type, page.sections.map((s) => s.key));
      const position = await nextPosition(tx.pageSection as never, { pageId });
      const section = await uniqueKey(() =>
        tx.pageSection.create({
          data: {
            pageId,
            key,
            type: body.type,
            position,
            isVisible: body.isVisible,
            data: data as Prisma.InputJsonObject,
            schemaVersion: SCHEMA_VERSION,
          },
        }),
      );
      if (body.afterId) {
        const ids = page.sections.map((s) => s.id);
        ids.splice(ids.indexOf(body.afterId) + 1, 0, section.id);
        await applyOrder(tx.pageSection as never, { pageId }, ids);
      }
      await this.audit.record(
        {
          action: 'page.section.create',
          entityType: 'page_section',
          entityId: section.id,
          changes: { page: page.slug, key, type: body.type },
        },
        tx,
      );
      const fresh = await tx.pageSection.findUniqueOrThrow({ where: { id: section.id } });
      return { page, section: fresh };
    });
    this.revalidation.notify([TAGS.page(page.slug)]);
    return this.sectionView(section);
  }

  async updateSection(id: string, body: UpdateSectionBody): Promise<SectionView> {
    const current = await this.prisma.pageSection.findUnique({ where: { id }, include: { page: true } });
    if (!current) throw new NotFoundError('Section not found.');
    let data: Record<string, unknown> | undefined;
    if (body.data) {
      if (!sectionType(current.type)) {
        throw new ValidationFailedError([
          { path: 'data', message: `The section type "${current.type}" is no longer supported; delete or replace it.` },
        ]);
      }
      data = this.validateData(current.type, body.data);
      await this.assertImages(current.type, data);
    }

    const section = await this.prisma.$transaction(async (tx) => {
      const section = await uniqueKey(() =>
        tx.pageSection.update({
          where: { id },
          data: {
            ...(body.key !== undefined ? { key: body.key } : {}),
            ...(body.isVisible !== undefined ? { isVisible: body.isVisible } : {}),
            ...(data ? { data: data as Prisma.InputJsonObject, schemaVersion: SCHEMA_VERSION } : {}),
          },
        }),
      );
      const changes = diffChanges(current as unknown as Record<string, unknown>, {
        key: body.key,
        isVisible: body.isVisible,
        data,
      });
      if (Object.keys(changes).length > 0) {
        await this.audit.record(
          {
            action: 'page.section.update',
            entityType: 'page_section',
            entityId: id,
            changes: { page: current.page.slug, key: section.key, ...changes },
          },
          tx,
        );
      }
      return section;
    });
    this.revalidation.notify([TAGS.page(current.page.slug)]);
    return this.sectionView(section);
  }

  async deleteSection(id: string): Promise<void> {
    const section = await this.prisma.$transaction(async (tx) => {
      const section = await tx.pageSection.findUnique({ where: { id }, include: { page: true } });
      if (!section) throw new NotFoundError('Section not found.');
      // The gap left in `position` is harmless: only the order matters, and
      // the next reorder renumbers 0..n-1.
      await tx.pageSection.delete({ where: { id } });
      await this.audit.record(
        {
          action: 'page.section.delete',
          entityType: 'page_section',
          entityId: id,
          changes: { page: section.page.slug, key: section.key, type: section.type, data: section.data },
        },
        tx,
      );
      return section;
    });
    this.revalidation.notify([TAGS.page(section.page.slug)]);
  }

  async reorderSections(pageId: string, ids: string[]): Promise<SectionView[]> {
    const page = await this.prisma.$transaction(async (tx) => {
      const page = await tx.page.findUnique({ where: { id: pageId } });
      if (!page) throw new NotFoundError('Page not found.');
      await applyOrder(tx.pageSection as never, { pageId }, ids);
      await this.audit.record(
        { action: 'page.section.reorder', entityType: 'page', entityId: pageId, changes: { order: ids } },
        tx,
      );
      return page;
    });
    this.revalidation.notify([TAGS.page(page.slug)]);
    const rows = await this.prisma.pageSection.findMany({ where: { pageId }, orderBy: { position: 'asc' } });
    return rows.map((row) => this.sectionView(row));
  }

  // --- Public ------------------------------------------------------------------------------

  async publicPages() {
    const rows = await this.prisma.page.findMany({
      where: { status: 'PUBLISHED' },
      select: { slug: true, path: true, noIndex: true, updatedAt: true },
      orderBy: { path: 'asc' },
    });
    return rows.map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString() }));
  }

  /** A published page with its visible sections; image ids are resolved to URLs in one query. */
  async publicPage(slug: string): Promise<PublicPageView> {
    const row = await this.prisma.page.findFirst({
      where: { slug, status: 'PUBLISHED' },
      include: { ogImage: { select: mediaSelect }, sections: { where: { isVisible: true }, orderBy: { position: 'asc' } } },
    });
    if (!row) throw new NotFoundError('Page not found.');

    const sections: { id: string; key: string; type: string; data: Record<string, unknown> }[] = [];
    for (const section of row.sections) {
      const definition = sectionType(section.type);
      const parsed = definition ? sectionDataSchema(section.type)!.safeParse(section.data) : undefined;
      if (!definition || !parsed?.success) {
        // Never break a public page over one bad section: skip it and leave a trace.
        this.logger.warn(`Skipping section ${section.id} (${section.type}) on page "${slug}": unknown type or invalid data`);
        continue;
      }
      sections.push({ id: section.id, key: section.key, type: section.type, data: parsed.data });
    }

    const ids = sections.flatMap((s) => imageRefs(sectionType(s.type)!.fields, s.data).map((ref) => ref.id));
    const media = await this.mediaById(ids);
    return {
      slug: row.slug,
      path: row.path,
      title: row.title,
      seoTitle: row.seoTitle,
      seoDescription: row.seoDescription,
      ogImage: row.ogImage ? this.media.view(row.ogImage) : null,
      noIndex: row.noIndex,
      updatedAt: row.updatedAt.toISOString(),
      sections: sections.map((s) => ({
        ...s,
        data: mapImages(sectionType(s.type)!.fields, s.data, (id) => media.get(id) ?? null),
      })),
    };
  }

  // --- Helpers ---------------------------------------------------------------------------------

  /** Validates `data` against the type's schema; errors point at `data.<field path>`. */
  private validateData(type: string, data: Record<string, unknown>): Record<string, unknown> {
    const schema = sectionDataSchema(type);
    if (!schema) throw new ValidationFailedError([{ path: 'type', message: 'Unknown section type.' }]);
    const result = schema.safeParse(data);
    if (!result.success) {
      throw new ValidationFailedError(
        result.error.issues.map(
          (issue): ErrorDetail => ({
            path: ['data', ...issue.path.map(String)].join('.'),
            message: issue.message,
          }),
        ),
      );
    }
    return result.data;
  }

  private async assertImages(type: string, data: Record<string, unknown>): Promise<void> {
    const refs = imageRefs(sectionType(type)!.fields, data);
    if (refs.length === 0) return;
    const found = await this.prisma.mediaAsset.findMany({
      where: { id: { in: [...new Set(refs.map((ref) => ref.id))] }, deletedAt: null },
      select: { id: true },
    });
    const existing = new Set(found.map((row) => row.id));
    const missing = refs.filter((ref) => !existing.has(ref.id));
    if (missing.length > 0) {
      throw new ValidationFailedError(
        missing.map((ref) => ({
          path: `data.${ref.path}`,
          message: 'This image does not exist (it may have been deleted).',
        })),
      );
    }
  }

  private async mediaById(ids: string[], db: Db = this.prisma): Promise<Map<string, MediaView>> {
    if (ids.length === 0) return new Map();
    const rows = await db.mediaAsset.findMany({
      where: { id: { in: [...new Set(ids)] }, deletedAt: null },
      select: mediaSelect,
    });
    return new Map(rows.map((row) => [row.id, this.media.view(row)]));
  }

  private pageView(row: PageRow): PageView {
    const { ogImage, sections, ...page } = row;
    return {
      ...page,
      publishedAt: page.publishedAt?.toISOString() ?? null,
      createdAt: page.createdAt.toISOString(),
      updatedAt: page.updatedAt.toISOString(),
      ogImage: ogImage ? this.media.view(ogImage) : null,
      sections: sections.map((section) => this.sectionView(section)),
    };
  }

  private sectionView(row: SectionRow): SectionView {
    return {
      id: row.id,
      key: row.key,
      type: row.type,
      position: row.position,
      isVisible: row.isVisible,
      data: (row.data ?? {}) as Record<string, unknown>,
      schemaVersion: row.schemaVersion,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}

/** "split" → "split", or "split_2", "split_3"… when taken. */
function freeKey(base: string, taken: string[]): string {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let n = 2; ; n += 1) if (!used.has(`${base}_${n}`)) return `${base}_${n}`;
}

async function uniqueKey<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof Error && (error as { code?: string }).code === 'P2002') {
      throw new ValidationFailedError([{ path: 'key', message: 'Another section of this page already uses this key.' }]);
    }
    throw error;
  }
}
