import { randomUUID } from 'node:crypto';
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { hasPermission, type AuthenticatedAdmin } from '../../common/auth/authenticated-admin.js';
import { AppError, NotFoundError } from '../../common/errors/app-error.js';
import { paginated, skipTake } from '../../common/http/pagination.js';
import type { Env } from '../../config/env.schema.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ALL_TAGS, RevalidationService } from '../../infrastructure/revalidation/revalidation.service.js';
import { STORAGE_DRIVER, type StorageDriver } from '../../infrastructure/storage/storage.driver.js';
import { PERMISSIONS, type Permission } from '../access-control/permissions.js';
import { AuditService, diffChanges } from '../audit/audit.service.js';
import { withoutImage } from '../pages/section-fields.js';
import { sectionDataSchema, sectionType } from '../pages/section-types.js';
import { blockType } from '../site-blocks/block-types.js';
import { cleanFilename, MAX_UPLOAD_BYTES, processImage, UnsupportedImageError } from './image-processing.js';
import { MediaPlacesForbiddenError, StylePhotoError, UnknownMediaError } from './media.errors.js';
import type { ListMediaQuery, MediaItem, MediaUsage } from './media.schemas.js';
import { type MediaFolder } from './media-folders.js';
import { mediaSelect, type MediaRow, type MediaView, toMediaView } from './media-view.js';

/** Soft-deleted images stay restorable this long before `media:purge` removes them. */
export const PURGE_AFTER_DAYS = 7;
/** Remote hosts whose images may be copied into the library ("make a local copy"). */
const COPYABLE_HOSTS = new Set(['images.unsplash.com']);

const itemSelect = {
  ...mediaSelect,
  folder: true,
  mimeType: true,
  sizeBytes: true,
  originalFilename: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  uploadedBy: { select: { id: true, name: true } },
} satisfies Prisma.MediaAssetSelect;
type ItemRow = Prisma.MediaAssetGetPayload<{ select: typeof itemSelect }>;

/** The permission needed to change each kind of place an image is used in ("delete anyway"). */
const PLACE_PERMISSION: Record<MediaUsage['kind'], Permission> = {
  settings_logo: PERMISSIONS.SETTINGS_MANAGE,
  settings_og_image: PERMISSIONS.SETTINGS_MANAGE,
  site_block: PERMISSIONS.SETTINGS_MANAGE,
  page_og_image: PERMISSIONS.CONTENT_WRITE,
  page_section: PERMISSIONS.CONTENT_WRITE,
  certification: PERMISSIONS.CONTENT_WRITE,
  sustainability_pillar: PERMISSIONS.CONTENT_WRITE,
  team_member: PERMISSIONS.CONTENT_WRITE,
  category_cover: PERMISSIONS.CATALOG_WRITE,
  category_gallery: PERMISSIONS.CATALOG_WRITE,
  style: PERMISSIONS.CATALOG_WRITE,
};

export class MediaInUseError extends AppError {
  constructor(usage: MediaUsage[]) {
    super(
      'MEDIA_IN_USE',
      `This image is still used in ${usage.length} ${usage.length === 1 ? 'place' : 'places'}. Replace it there first.`,
      HttpStatus.CONFLICT,
      usage.map((u) => ({ path: u.kind, message: u.label })),
    );
  }
}

/**
 * The media library (design §11): uploads through the image pipeline, alt
 * text, where-used, safe deletion (blocked while used, soft-deleted, purged
 * after PURGE_AFTER_DAYS), and copying external images into storage.
 */
@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);
  readonly baseUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly revalidation: RevalidationService,
    @Inject(STORAGE_DRIVER) private readonly storage: StorageDriver,
    config: ConfigService<Env, true>,
  ) {
    this.baseUrl = config.get('MEDIA_PUBLIC_BASE_URL', { infer: true });
  }

  view(row: MediaRow): MediaView {
    return toMediaView(row, this.baseUrl);
  }

  // --- Reading ----------------------------------------------------------------------------

  async list(query: ListMediaQuery) {
    const where: Prisma.MediaAssetWhereInput = {
      deletedAt: query.deleted ? { not: null } : null,
      ...(query.source ? { source: query.source } : {}),
      ...(query.folder ? { folder: query.folder } : {}),
      ...(query.q
        ? {
            OR: [
              { altText: { contains: query.q, mode: 'insensitive' } },
              { originalFilename: { contains: query.q, mode: 'insensitive' } },
              { externalUrl: { contains: query.q } },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.mediaAsset.findMany({
        where,
        select: itemSelect,
        orderBy: [query.deleted ? { deletedAt: 'desc' } : { createdAt: 'desc' }, { id: 'asc' }],
        ...skipTake(query),
      }),
      this.prisma.mediaAsset.count({ where }),
    ]);
    return paginated(
      rows.map((row) => this.item(row)),
      total,
      query,
    );
  }

  /** One image, including a recently deleted one (so it can be restored). */
  async get(id: string): Promise<MediaItem> {
    const row = await this.prisma.mediaAsset.findUnique({ where: { id }, select: itemSelect });
    if (!row) throw new NotFoundError('Image not found.');
    return this.item(row);
  }

  /** Confirms every id is an existing, not-deleted asset (422 otherwise, pointing at the field). */
  async assertExists(ids: (string | null | undefined)[], field: string): Promise<void> {
    const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
    if (wanted.length === 0) return;
    const found = await this.prisma.mediaAsset.findMany({
      where: { id: { in: wanted }, deletedAt: null },
      select: { id: true },
    });
    if (found.length !== wanted.length) throw new UnknownMediaError(field);
  }

  /** Every place the image is referenced: foreign keys plus page-section JSON. */
  async usage(id: string): Promise<MediaUsage[]> {
    const [settings, pages, covers, gallery, styles, certifications, pillars, team, sections, blocks] = await Promise.all([
      this.prisma.siteSettings.findMany({
        where: { OR: [{ logoId: id }, { defaultOgImageId: id }] },
        select: { logoId: true, defaultOgImageId: true },
      }),
      this.prisma.page.findMany({ where: { ogImageId: id }, select: { id: true, title: true } }),
      this.prisma.productCategory.findMany({ where: { coverId: id }, select: { id: true, name: true } }),
      this.prisma.categoryGalleryImage.findMany({
        where: { mediaId: id },
        select: { id: true, category: { select: { id: true, name: true } } },
      }),
      this.prisma.productStyle.findMany({
        where: { imageId: id },
        select: { id: true, name: true, categoryId: true },
      }),
      this.prisma.certification.findMany({ where: { logoId: id }, select: { id: true, name: true } }),
      this.prisma.sustainabilityPillar.findMany({ where: { imageId: id }, select: { id: true, title: true } }),
      this.prisma.teamMember.findMany({ where: { portraitId: id }, select: { id: true, name: true } }),
      // Section data is JSON; image fields hold the id as a string. `id` is a validated UUID.
      this.prisma.$queryRaw<{ id: string; key: string; page_id: string; page_title: string }[]>`
        SELECT s.id, s.key, p.id AS page_id, p.title AS page_title
        FROM page_section s JOIN page p ON p.id = s.page_id
        WHERE s.data::text LIKE ${`%"${id}"%`}
        ORDER BY p.title, s.position`,
      // Header / footer / intro blocks: image fields hold the id as a string, like sections.
      this.prisma.$queryRaw<{ key: string }[]>`
        SELECT key FROM site_block WHERE data::text LIKE ${`%"${id}"%`} ORDER BY key`,
    ]);
    const usage: MediaUsage[] = [];
    for (const s of settings) {
      if (s.logoId === id) usage.push({ kind: 'settings_logo', id: '1', parentId: null, label: 'Site settings: logo' });
      if (s.defaultOgImageId === id) {
        usage.push({ kind: 'settings_og_image', id: '1', parentId: null, label: 'Site settings: default sharing image' });
      }
    }
    for (const p of pages) usage.push({ kind: 'page_og_image', id: p.id, parentId: p.id, label: `Page “${p.title}”: sharing image` });
    for (const s of sections) {
      usage.push({ kind: 'page_section', id: s.id, parentId: s.page_id, label: `Page “${s.page_title}”: section #${s.key}` });
    }
    for (const c of covers) usage.push({ kind: 'category_cover', id: c.id, parentId: c.id, label: `Category “${c.name}”: cover` });
    for (const g of gallery) {
      usage.push({ kind: 'category_gallery', id: g.id, parentId: g.category.id, label: `Category “${g.category.name}”: gallery` });
    }
    for (const s of styles) usage.push({ kind: 'style', id: s.id, parentId: s.categoryId, label: `Style “${s.name}”` });
    for (const c of certifications) usage.push({ kind: 'certification', id: c.id, parentId: null, label: `Certification “${c.name}”: logo` });
    for (const p of pillars) {
      usage.push({ kind: 'sustainability_pillar', id: p.id, parentId: null, label: `Sustainability pillar “${p.title}”` });
    }
    for (const t of team) usage.push({ kind: 'team_member', id: t.id, parentId: null, label: `Team member “${t.name}”: portrait` });
    const blockNames: Record<string, string> = { header: 'Header', footer: 'Footer', intro: 'Intro screen' };
    for (const b of blocks) usage.push({ kind: 'site_block', id: b.key, parentId: null, label: `${blockNames[b.key] ?? b.key}: image` });
    return usage;
  }

  // --- Writing -------------------------------------------------------------------------------

  async upload(
    file: { buffer: Buffer; originalname?: string } | undefined,
    alt: string,
    adminId: string | null,
    folder: MediaFolder = 'general',
  ): Promise<MediaItem> {
    if (!file?.buffer) throw new UnsupportedImageError('Choose an image file to upload.');
    const image = await processImage(file.buffer);
    const key = newKey(image.extension);
    await this.storage.put(key, image.data, image.contentType);
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const row = await tx.mediaAsset.create({
          data: {
            source: 'UPLOAD',
            storageKey: key,
            originalFilename: cleanFilename(file.originalname),
            mimeType: image.contentType,
            sizeBytes: image.data.length,
            width: image.width,
            height: image.height,
            altText: alt,
            folder,
            uploadedById: adminId,
          },
          select: itemSelect,
        });
        await this.audit.record(
          {
            action: 'media.upload',
            entityType: 'media_asset',
            entityId: row.id,
            changes: { key, filename: row.originalFilename, width: row.width, height: row.height, bytes: row.sizeBytes, folder },
          },
          tx,
        );
        return row;
      });
      return this.item(row);
    } catch (error) {
      // No orphan files: the row failed, so the file goes too.
      await this.storage.delete(key).catch(() => undefined);
      throw error;
    }
  }

  /** Changes the description (alt text) and/or the admin section of an image. */
  async update(id: string, body: { alt?: string; folder?: MediaFolder }): Promise<MediaItem> {
    const row = await this.prisma.$transaction(async (tx) => {
      const before = await tx.mediaAsset.findUnique({ where: { id } });
      if (!before) throw new NotFoundError('Image not found.');
      const data = { ...(body.alt !== undefined ? { altText: body.alt } : {}), ...(body.folder ? { folder: body.folder } : {}) };
      const row = await tx.mediaAsset.update({ where: { id }, data, select: itemSelect });
      const changes = diffChanges(before as unknown as Record<string, unknown>, data);
      if (Object.keys(changes).length > 0) {
        await this.audit.record({ action: 'media.update', entityType: 'media_asset', entityId: id, changes }, tx);
      }
      return { row, altChanged: body.alt !== undefined && before.altText !== body.alt };
    });
    // Alt text is shown on the website wherever the image is used (the section is admin-only).
    if (row.altChanged && (await this.usage(id)).length > 0) this.revalidation.notify(ALL_TAGS);
    return this.item(row.row);
  }

  /** Soft delete; refused (409 MEDIA_IN_USE, with the places) while the image is used anywhere. */
  async delete(id: string): Promise<void> {
    const row = await this.prisma.mediaAsset.findUnique({ where: { id }, select: { id: true, deletedAt: true } });
    if (!row || row.deletedAt) throw new NotFoundError('Image not found.');
    const usage = await this.usage(id);
    if (usage.length > 0) throw new MediaInUseError(usage);
    await this.prisma.$transaction(async (tx) => {
      await tx.mediaAsset.update({ where: { id }, data: { deletedAt: new Date() } });
      await this.audit.record({ action: 'media.delete', entityType: 'media_asset', entityId: id }, tx);
    });
  }

  /**
   * "Delete anyway": removes the image from every place it is used, then soft-deletes it.
   * Each place is left without the image: optional image fields are emptied, gallery entries and
   * list items that needed it are removed, and a page section that no longer has the images it
   * requires is hidden (Admin shows it as hidden, to fix and show again). A style always needs a
   * photo, so an image that is a style's photo is refused (409 MEDIA_STYLE_PHOTO). Restoring the
   * image later does not put it back in those places.
   */
  async deleteEverywhere(id: string, admin: AuthenticatedAdmin): Promise<{ removedFrom: number; hiddenSections: number }> {
    const row = await this.prisma.mediaAsset.findUnique({ where: { id }, select: { id: true, deletedAt: true } });
    if (!row || row.deletedAt) throw new NotFoundError('Image not found.');
    const usage = await this.usage(id);

    const styles = usage.filter((u) => u.kind === 'style').map((u) => u.label);
    if (styles.length > 0) throw new StylePhotoError(styles);
    const forbidden = usage
      .map((u) => ({ permission: PLACE_PERMISSION[u.kind], label: u.label }))
      .filter((p) => !hasPermission(admin, p.permission));
    if (forbidden.length > 0) throw new MediaPlacesForbiddenError(forbidden);

    const hiddenSections = await this.prisma.$transaction(async (tx) => {
      await tx.siteSettings.updateMany({ where: { logoId: id }, data: { logoId: null } });
      await tx.siteSettings.updateMany({ where: { defaultOgImageId: id }, data: { defaultOgImageId: null } });
      await tx.page.updateMany({ where: { ogImageId: id }, data: { ogImageId: null } });
      await tx.productCategory.updateMany({ where: { coverId: id }, data: { coverId: null } });
      await tx.categoryGalleryImage.deleteMany({ where: { mediaId: id } });
      await tx.certification.updateMany({ where: { logoId: id }, data: { logoId: null } });
      await tx.sustainabilityPillar.updateMany({ where: { imageId: id }, data: { imageId: null } });
      await tx.teamMember.updateMany({ where: { portraitId: id }, data: { portraitId: null } });

      // Page sections and site blocks keep image ids in their JSON data.
      let hidden = 0;
      const sectionIds = usage.filter((u) => u.kind === 'page_section').map((u) => u.id);
      const sections = await tx.pageSection.findMany({ where: { id: { in: sectionIds } }, select: { id: true, type: true, data: true, isVisible: true } });
      for (const section of sections) {
        const definition = sectionType(section.type);
        if (!definition) continue;
        const data = withoutImage(definition.fields, section.data as Record<string, unknown>, id);
        const valid = sectionDataSchema(section.type)!.safeParse(data).success;
        if (!valid && section.isVisible) hidden += 1;
        await tx.pageSection.update({
          where: { id: section.id },
          data: { data: data as Prisma.InputJsonValue, ...(valid ? {} : { isVisible: false }) },
        });
      }
      const blockKeys = usage.filter((u) => u.kind === 'site_block').map((u) => u.id);
      const blocks = await tx.siteBlock.findMany({ where: { key: { in: blockKeys } } });
      for (const block of blocks) {
        const type = blockType(block.key);
        if (!type) continue;
        const data = withoutImage(type.fields, block.data as Record<string, unknown>, id);
        await tx.siteBlock.update({ where: { key: block.key }, data: { data: data as Prisma.InputJsonValue } });
      }

      await tx.mediaAsset.update({ where: { id }, data: { deletedAt: new Date() } });
      await this.audit.record(
        {
          action: 'media.delete_everywhere',
          entityType: 'media_asset',
          entityId: id,
          changes: { removedFrom: usage.map((u) => u.label), hiddenSections: hidden },
        },
        tx,
      );
      return hidden;
    });

    // Something on the website changed wherever the image was used.
    if (usage.length > 0) this.revalidation.notify(ALL_TAGS);
    return { removedFrom: usage.length, hiddenSections };
  }

  async restore(id: string): Promise<MediaItem> {
    const row = await this.prisma.$transaction(async (tx) => {
      const before = await tx.mediaAsset.findUnique({ where: { id }, select: { deletedAt: true } });
      if (!before) throw new NotFoundError('Image not found.');
      const row = await tx.mediaAsset.update({ where: { id }, data: { deletedAt: null }, select: itemSelect });
      if (before.deletedAt) await this.audit.record({ action: 'media.restore', entityType: 'media_asset', entityId: id }, tx);
      return row;
    });
    return this.item(row);
  }

  /**
   * Copies an external image (Unsplash) into our own storage and turns the
   * asset into an upload **in place**: the id stays, so every page, category
   * and section using it switches to the local copy without any edit.
   */
  async copyExternal(id: string): Promise<MediaItem> {
    const row = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!row || row.deletedAt) throw new NotFoundError('Image not found.');
    if (row.source !== 'EXTERNAL' || !row.externalUrl) {
      throw new AppError('NOT_EXTERNAL', 'This image is already stored on our server.', HttpStatus.CONFLICT);
    }
    const url = new URL(row.externalUrl);
    if (url.protocol !== 'https:' || !COPYABLE_HOSTS.has(url.hostname)) {
      throw new AppError('HOST_NOT_ALLOWED', `Images from ${url.hostname} cannot be copied automatically.`, HttpStatus.UNPROCESSABLE_ENTITY);
    }
    // Ask for at most our stored size; Unsplash scales on its side.
    url.searchParams.set('w', '3200');
    url.searchParams.set('fm', 'jpg');
    const image = await processImage(await download(url));
    const key = newKey(image.extension);
    await this.storage.put(key, image.data, image.contentType);
    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.mediaAsset.update({
          where: { id },
          data: {
            source: 'UPLOAD',
            storageKey: key,
            externalUrl: null,
            originalFilename: cleanFilename(`${url.pathname.split('/').pop() ?? 'unsplash'}.jpg`),
            mimeType: image.contentType,
            sizeBytes: image.data.length,
            width: image.width,
            height: image.height,
          },
          select: itemSelect,
        });
        await this.audit.record(
          { action: 'media.copy_external', entityType: 'media_asset', entityId: id, changes: { from: row.externalUrl, key } },
          tx,
        );
        return updated;
      });
      // The image's URL changed everywhere it is used.
      this.revalidation.notify(ALL_TAGS);
      return this.item(updated);
    } catch (error) {
      await this.storage.delete(key).catch(() => undefined);
      throw error;
    }
  }

  /** Removes images deleted more than PURGE_AFTER_DAYS ago: the file, then the row. */
  async purgeDeleted(now = new Date()): Promise<{ purged: number; failed: number }> {
    const cutoff = new Date(now.getTime() - PURGE_AFTER_DAYS * 24 * 60 * 60 * 1000);
    const rows = await this.prisma.mediaAsset.findMany({
      where: { deletedAt: { lt: cutoff } },
      select: { id: true, storageKey: true },
    });
    let purged = 0;
    let failed = 0;
    for (const row of rows) {
      try {
        // Re-check: a restore or a new reference must win over the purge.
        if ((await this.usage(row.id)).length > 0) throw new Error('still referenced');
        await this.prisma.mediaAsset.delete({ where: { id: row.id, deletedAt: { lt: cutoff } } });
        if (row.storageKey) await this.storage.delete(row.storageKey);
        purged += 1;
      } catch (error) {
        failed += 1;
        this.logger.warn(`Could not purge media ${row.id}: ${(error as Error).message}`);
      }
    }
    return { purged, failed };
  }

  // --- Files ------------------------------------------------------------------------------------

  /** An uploaded file for the public file route; null if unknown or deleted. */
  async openFile(key: string) {
    const row = await this.prisma.mediaAsset.findFirst({
      where: { storageKey: key, deletedAt: null },
      select: { mimeType: true },
    });
    if (!row) return null;
    const file = await this.storage.open(key);
    return file ? { ...file, contentType: row.mimeType ?? 'application/octet-stream' } : null;
  }

  private item(row: ItemRow): MediaItem {
    return {
      ...this.view(row),
      source: row.source,
      folder: row.folder as MediaFolder,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      originalFilename: row.originalFilename,
      externalUrl: row.externalUrl,
      uploadedBy: row.uploadedBy,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      deletedAt: row.deletedAt?.toISOString() ?? null,
    };
  }
}

/** "2026/11/<uuid>.webp": random, never reused, grouped by month. */
function newKey(extension: string, now = new Date()): string {
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${now.getUTCFullYear()}/${month}/${randomUUID()}.${extension}`;
}

/** Downloads an image with a time limit and a size cap; redirects are not followed. */
async function download(url: URL): Promise<Buffer> {
  let response: Response;
  try {
    response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new AppError('DOWNLOAD_FAILED', 'The image could not be downloaded. Try again later.', HttpStatus.BAD_GATEWAY);
  }
  if (!response.ok || !response.body) {
    throw new AppError('DOWNLOAD_FAILED', `The image could not be downloaded (${response.status}).`, HttpStatus.BAD_GATEWAY);
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > MAX_UPLOAD_BYTES) {
      throw new AppError('DOWNLOAD_TOO_LARGE', 'The remote image is larger than 10 MB.', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
