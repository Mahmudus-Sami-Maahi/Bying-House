import { assertStatusChangeAllowed } from '../../common/auth/publish-rule.js';
import { Injectable } from '@nestjs/common';
import { applyOrder, nextPosition, publishedAtFor } from '../../common/content/ordering.js';
import type { ContentStatus } from '../../common/content/schemas.js';
import { NotFoundError, ValidationFailedError } from '../../common/errors/app-error.js';
import type { Db } from '../../database/db-client.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { RevalidationService, TAGS } from '../../infrastructure/revalidation/revalidation.service.js';
import { AuditService, diffChanges } from '../audit/audit.service.js';
import { mediaSelect } from '../media/media-view.js';
import { MediaService } from '../media/media.service.js';
import type {
  CategorySummary,
  CategoryView,
  CreateCategoryBody,
  CreateStyleBody,
  StyleView,
  UpdateCategoryBody,
  UpdateStyleBody,
} from './catalog.schemas.js';

const styleInclude = { image: { select: mediaSelect } } satisfies Prisma.ProductStyleInclude;
const categoryInclude = {
  cover: { select: mediaSelect },
  gallery: { orderBy: { position: 'asc' }, include: { media: { select: mediaSelect } } },
  styles: { orderBy: { position: 'asc' }, include: styleInclude },
} satisfies Prisma.ProductCategoryInclude;

type StyleRow = Prisma.ProductStyleGetPayload<{ include: typeof styleInclude }>;
type CategoryRow = Prisma.ProductCategoryGetPayload<{ include: typeof categoryInclude }>;

/**
 * Product categories (each with a landing page at /products/{slug}), their
 * ordered galleries and styles (design §6.2, §7.3 "Catalog").
 * Every write invalidates the `catalog` tag plus the affected category's tag.
 */
@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly audit: AuditService,
    private readonly revalidation: RevalidationService,
  ) {}

  // --- Admin: categories ------------------------------------------------------

  async listCategories(status?: ContentStatus): Promise<(CategorySummary & { styleCount: number })[]> {
    const rows = await this.prisma.productCategory.findMany({
      where: status ? { status } : {},
      orderBy: { position: 'asc' },
      include: { cover: { select: mediaSelect }, _count: { select: { styles: true } } },
    });
    return rows.map((row) => ({ ...this.summary(row), styleCount: row._count.styles }));
  }

  async getCategory(id: string): Promise<CategoryView> {
    const row = await this.prisma.productCategory.findUnique({ where: { id }, include: categoryInclude });
    if (!row) throw new NotFoundError('Category not found.');
    return this.category(row);
  }

  /** `canPublish`: whether the admin holds content.publish (scripts and imports may publish). */
  async createCategory(body: CreateCategoryBody, canPublish = true): Promise<CategoryView> {
    const { status, galleryIds, ...fields } = body;
    assertStatusChangeAllowed(canPublish, status, null);
    await this.media.assertExists([fields.coverId], 'coverId');
    await this.media.assertExists(galleryIds, 'galleryIds');

    const row = await this.prisma.$transaction(async (tx) => {
      const position = await nextPosition(tx.productCategory as never, {});
      const created = await uniqueSlug(() =>
        tx.productCategory.create({
          data: {
            ...fields,
            position,
            status,
            publishedAt: publishedAtFor(status, null) ?? null,
            gallery: { create: galleryIds.map((mediaId, i) => ({ mediaId, position: i })) },
          },
          include: categoryInclude,
        }),
      );
      await this.audit.record(
        {
          action: 'catalog.category.create',
          entityType: 'product_category',
          entityId: created.id,
          changes: { slug: created.slug, name: created.name, status },
        },
        tx,
      );
      return created;
    });
    this.revalidation.notify([TAGS.catalog, TAGS.category(row.slug), TAGS.sitemap]);
    return this.category(row);
  }

  async updateCategory(id: string, body: UpdateCategoryBody, canPublish = true): Promise<CategoryView> {
    const { status, ...fields } = body;
    await this.media.assertExists([fields.coverId], 'coverId');

    const { before, row } = await this.prisma.$transaction(async (tx) => {
      const before = await tx.productCategory.findUnique({ where: { id } });
      if (!before) throw new NotFoundError('Category not found.');
      assertStatusChangeAllowed(canPublish, status, before.status);
      const row = await uniqueSlug(() =>
        tx.productCategory.update({
          where: { id },
          data: { ...fields, ...(status ? { status, publishedAt: publishedAtFor(status, before.publishedAt) } : {}) },
          include: categoryInclude,
        }),
      );
      const changes = diffChanges(before as unknown as Record<string, unknown>, {
        ...fields,
        ...(status ? { status } : {}),
      });
      if (Object.keys(changes).length > 0) {
        await this.audit.record(
          { action: 'catalog.category.update', entityType: 'product_category', entityId: id, changes },
          tx,
        );
      }
      return { before, row };
    });
    // A renamed slug: both the old and the new page must refresh.
    this.revalidation.notify([TAGS.catalog, TAGS.category(before.slug), TAGS.category(row.slug), TAGS.sitemap]);
    return this.category(row);
  }

  /** Deletes the category with its styles and gallery rows (images stay in the library). Inquiries keep their snapshot. */
  async deleteCategory(id: string): Promise<void> {
    const before = await this.prisma.$transaction(async (tx) => {
      const before = await tx.productCategory.findUnique({
        where: { id },
        include: { _count: { select: { styles: true } } },
      });
      if (!before) throw new NotFoundError('Category not found.');
      await tx.productCategory.delete({ where: { id } });
      await this.audit.record(
        {
          action: 'catalog.category.delete',
          entityType: 'product_category',
          entityId: id,
          changes: { slug: before.slug, name: before.name, stylesDeleted: before._count.styles },
        },
        tx,
      );
      return before;
    });
    this.revalidation.notify([TAGS.catalog, TAGS.category(before.slug), TAGS.sitemap]);
  }

  async reorderCategories(ids: string[]): Promise<(CategorySummary & { styleCount: number })[]> {
    await this.prisma.$transaction(async (tx) => {
      await applyOrder(tx.productCategory as never, {}, ids);
      await this.audit.record(
        { action: 'catalog.category.reorder', entityType: 'product_category', changes: { ids } },
        tx,
      );
    });
    this.revalidation.notify([TAGS.catalog]);
    return this.listCategories();
  }

  async setGallery(id: string, mediaIds: string[]): Promise<CategoryView> {
    await this.media.assertExists(mediaIds, 'mediaIds');
    const row = await this.prisma.$transaction(async (tx) => {
      const before = await tx.productCategory.findUnique({
        where: { id },
        include: { gallery: { orderBy: { position: 'asc' } } },
      });
      if (!before) throw new NotFoundError('Category not found.');
      await tx.categoryGalleryImage.deleteMany({ where: { categoryId: id } });
      await tx.categoryGalleryImage.createMany({
        data: mediaIds.map((mediaId, position) => ({ categoryId: id, mediaId, position })),
      });
      await this.audit.record(
        {
          action: 'catalog.category.gallery',
          entityType: 'product_category',
          entityId: id,
          changes: { from: before.gallery.map((g) => g.mediaId), to: mediaIds },
        },
        tx,
      );
      return tx.productCategory.findUniqueOrThrow({ where: { id }, include: categoryInclude });
    });
    this.revalidation.notify([TAGS.catalog, TAGS.category(row.slug)]);
    return this.category(row);
  }

  // --- Admin: styles ----------------------------------------------------------

  async createStyle(categoryId: string, body: CreateStyleBody, canPublish = true): Promise<StyleView> {
    const { status, ...fields } = body;
    assertStatusChangeAllowed(canPublish, status, null);
    await this.media.assertExists([fields.imageId], 'imageId');
    const { row, slug } = await this.prisma.$transaction(async (tx) => {
      const category = await this.categoryOrThrow(tx, categoryId);
      const position = await nextPosition(tx.productStyle as never, { categoryId });
      const row = await tx.productStyle.create({
        data: { ...fields, categoryId, position, status, publishedAt: publishedAtFor(status, null) ?? null },
        include: styleInclude,
      });
      await this.audit.record(
        {
          action: 'catalog.style.create',
          entityType: 'product_style',
          entityId: row.id,
          changes: { category: category.slug, name: row.name, status },
        },
        tx,
      );
      return { row, slug: category.slug };
    });
    this.revalidation.notify([TAGS.catalog, TAGS.category(slug)]);
    return this.style(row);
  }

  async updateStyle(id: string, body: UpdateStyleBody, canPublish = true): Promise<StyleView> {
    const { status, ...fields } = body;
    await this.media.assertExists([fields.imageId], 'imageId');
    const { row, slug } = await this.prisma.$transaction(async (tx) => {
      const before = await tx.productStyle.findUnique({
        where: { id },
        include: { category: { select: { slug: true } } },
      });
      if (!before) throw new NotFoundError('Style not found.');
      assertStatusChangeAllowed(canPublish, status, before.status);
      const row = await tx.productStyle.update({
        where: { id },
        data: { ...fields, ...(status ? { status, publishedAt: publishedAtFor(status, before.publishedAt) } : {}) },
        include: styleInclude,
      });
      const changes = diffChanges(before as unknown as Record<string, unknown>, {
        ...fields,
        ...(status ? { status } : {}),
      });
      if (Object.keys(changes).length > 0) {
        await this.audit.record(
          { action: 'catalog.style.update', entityType: 'product_style', entityId: id, changes },
          tx,
        );
      }
      return { row, slug: before.category.slug };
    });
    this.revalidation.notify([TAGS.catalog, TAGS.category(slug)]);
    return this.style(row);
  }

  async deleteStyle(id: string): Promise<void> {
    const slug = await this.prisma.$transaction(async (tx) => {
      const before = await tx.productStyle.findUnique({
        where: { id },
        include: { category: { select: { slug: true } } },
      });
      if (!before) throw new NotFoundError('Style not found.');
      await tx.productStyle.delete({ where: { id } });
      await this.audit.record(
        {
          action: 'catalog.style.delete',
          entityType: 'product_style',
          entityId: id,
          changes: { category: before.category.slug, name: before.name },
        },
        tx,
      );
      return before.category.slug;
    });
    this.revalidation.notify([TAGS.catalog, TAGS.category(slug)]);
  }

  async reorderStyles(categoryId: string, ids: string[]): Promise<StyleView[]> {
    const slug = await this.prisma.$transaction(async (tx) => {
      const category = await this.categoryOrThrow(tx, categoryId);
      await applyOrder(tx.productStyle as never, { categoryId }, ids);
      await this.audit.record(
        { action: 'catalog.style.reorder', entityType: 'product_category', entityId: categoryId, changes: { ids } },
        tx,
      );
      return category.slug;
    });
    this.revalidation.notify([TAGS.catalog, TAGS.category(slug)]);
    const rows = await this.prisma.productStyle.findMany({
      where: { categoryId },
      orderBy: { position: 'asc' },
      include: styleInclude,
    });
    return rows.map((row) => this.style(row));
  }

  // --- Public -----------------------------------------------------------------

  async publicCategories(): Promise<CategorySummary[]> {
    const rows = await this.prisma.productCategory.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: { position: 'asc' },
      include: { cover: { select: mediaSelect } },
    });
    return rows.map((row) => this.summary(row));
  }

  /** A published category with its published styles, gallery and prev/next neighbours (wrapping around). */
  async publicCategory(slug: string) {
    const all = await this.prisma.productCategory.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: { position: 'asc' },
      select: { slug: true, name: true },
    });
    const index = all.findIndex((c) => c.slug === slug);
    if (index === -1) throw new NotFoundError('Collection not found.');

    const row = await this.prisma.productCategory.findUniqueOrThrow({
      where: { slug },
      include: {
        ...categoryInclude,
        styles: { where: { status: 'PUBLISHED' }, orderBy: { position: 'asc' }, include: styleInclude },
      },
    });
    const wrap = (i: number) => all[(i + all.length) % all.length];
    return {
      ...this.category(row),
      index: index + 1,
      total: all.length,
      previous: all.length > 1 ? wrap(index - 1) : null,
      next: all.length > 1 ? wrap(index + 1) : null,
    };
  }

  /** Published styles of published categories, for the explorer (?category=slug to filter). */
  async publicStyles(categorySlug?: string) {
    const rows = await this.prisma.productStyle.findMany({
      where: {
        status: 'PUBLISHED',
        category: { status: 'PUBLISHED', ...(categorySlug ? { slug: categorySlug } : {}) },
      },
      orderBy: [{ category: { position: 'asc' } }, { position: 'asc' }],
      include: { ...styleInclude, category: { select: { slug: true, name: true } } },
    });
    return rows.map(({ category, ...row }) => ({
      ...this.style(row),
      categorySlug: category.slug,
      categoryName: category.name,
    }));
  }

  // --- helpers ----------------------------------------------------------------

  private async categoryOrThrow(db: Db, id: string) {
    const category = await db.productCategory.findUnique({ where: { id }, select: { slug: true } });
    if (!category) throw new NotFoundError('Category not found.');
    return category;
  }

  private summary(row: Omit<CategoryRow, 'gallery' | 'styles'>): CategorySummary {
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      shortName: row.shortName,
      tagline: row.tagline,
      description: row.description,
      cover: row.cover ? this.media.view(row.cover) : null,
      moq: row.moq,
      leadTime: row.leadTime,
      sizes: row.sizes,
      noIndex: row.noIndex,
      status: row.status,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      position: row.position,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private category(row: CategoryRow): CategoryView {
    return {
      ...this.summary(row),
      fabrics: row.fabrics,
      finishes: row.finishes,
      seoTitle: row.seoTitle,
      seoDescription: row.seoDescription,
      gallery: row.gallery.map((g) => this.media.view(g.media)),
      styles: row.styles.map((s) => this.style(s)),
    };
  }

  private style(row: StyleRow): StyleView {
    return {
      id: row.id,
      categoryId: row.categoryId,
      name: row.name,
      image: this.media.view(row.image),
      fabric: row.fabric,
      detail: row.detail,
      status: row.status,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      position: row.position,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}

async function uniqueSlug<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof Error && (error as { code?: string }).code === 'P2002') {
      throw new ValidationFailedError([{ path: 'slug', message: 'Another category already uses this slug.' }]);
    }
    throw error;
  }
}
