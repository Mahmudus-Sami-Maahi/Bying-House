import { Injectable, Logger } from '@nestjs/common';
import { NotFoundError, ValidationFailedError, type ErrorDetail } from '../../common/errors/app-error.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { RevalidationService, TAGS } from '../../infrastructure/revalidation/revalidation.service.js';
import { AuditService, diffChanges } from '../audit/audit.service.js';
import { mediaSelect, type MediaView } from '../media/media-view.js';
import { MediaService } from '../media/media.service.js';
import { imageRefs, mapImages } from '../pages/section-fields.js';
import { BLOCK_TYPES, blockDataSchema, blockType, withDefaults, type BlockKey } from './block-types.js';
import type { AdminBlockView } from './site-blocks.schemas.js';
import { normaliseSearchBlock, organizationProblems } from './seo-blocks.js';
import { normaliseTheme, PRESETS, resolvePalette, themeProblems } from './theme.js';

/** Header, footer, intro screen and theme colours: one row per block, edited by Owners (settings.manage). */
@Injectable()
export class SiteBlocksService {
  private readonly logger = new Logger(SiteBlocksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly audit: AuditService,
    private readonly revalidation: RevalidationService,
  ) {}

  /** Every block with its fields (for the editor) and current values, defaults filled in. */
  async list(): Promise<AdminBlockView[]> {
    const rows = await this.prisma.siteBlock.findMany();
    return BLOCK_TYPES.map((type) => {
      const row = rows.find((r) => r.key === type.key);
      return this.adminView(type.key, row ?? null);
    });
  }

  async get(key: string): Promise<AdminBlockView> {
    const type = this.typeOrThrow(key);
    const row = await this.prisma.siteBlock.findUnique({ where: { key: type.key } });
    return this.adminView(type.key, row);
  }

  async update(key: string, data: Record<string, unknown>): Promise<AdminBlockView> {
    const type = this.typeOrThrow(key);
    const parsed = blockDataSchema(type.key).safeParse(data);
    if (!parsed.success) {
      throw new ValidationFailedError(
        parsed.error.issues.map((issue): ErrorDetail => ({ path: ['data', ...issue.path.map(String)].join('.'), message: issue.message })),
      );
    }
    let clean = parsed.data;
    if (type.key === 'theme') {
      clean = normaliseTheme(clean);
      const problems = themeProblems(resolvePalette(clean));
      if (problems.length > 0) throw new ValidationFailedError(problems);
    }
    if (type.key === 'search') {
      const result = normaliseSearchBlock(clean);
      if (result.problems.length > 0) throw new ValidationFailedError(result.problems);
      clean = result.data;
    }
    if (type.key === 'organization') {
      const problems = organizationProblems(clean);
      if (problems.length > 0) throw new ValidationFailedError(problems);
    }
    await this.assertImages(type.key, clean);

    const row = await this.prisma.$transaction(async (tx) => {
      const before = await tx.siteBlock.findUnique({ where: { key: type.key } });
      const saved = await tx.siteBlock.upsert({
        where: { key: type.key },
        create: { key: type.key, data: clean as Prisma.InputJsonValue },
        update: { data: clean as Prisma.InputJsonValue },
      });
      const changes = diffChanges((before?.data as Record<string, unknown> | undefined) ?? {}, clean);
      if (Object.keys(changes).length > 0) {
        await this.audit.record({ action: 'site_block.update', entityType: 'site_block', entityId: type.key, changes }, tx);
      }
      return saved;
    });
    // The header, footer and intro are part of every page (loaded with the site settings).
    this.revalidation.notify([TAGS.settings]);
    return this.adminView(type.key, row);
  }

  /** Public: every block with defaults filled in and images as `{ id, url, alt, width, height }` (or null). */
  async publicBlocks(): Promise<Record<BlockKey, Record<string, unknown>>> {
    const rows = await this.prisma.siteBlock.findMany();
    const values = BLOCK_TYPES.map((type) => ({ type, data: this.current(type.key, rows.find((r) => r.key === type.key)?.data) }));
    const ids = values.flatMap(({ type, data }) => imageRefs(type.fields, data).map((ref) => ref.id));
    const media = await this.mediaById(ids);
    return Object.fromEntries(
      values.map(({ type, data }) => [
        type.key,
        type.key === 'theme' ? { ...data, palette: resolvePalette(data) } : mapImages(type.fields, data, (id) => media.get(id) ?? null),
      ]),
    ) as Record<BlockKey, Record<string, unknown>>;
  }

  // --- Helpers ---------------------------------------------------------------------------------

  private typeOrThrow(key: string) {
    const type = blockType(key);
    if (!type) throw new NotFoundError('Unknown block. Use header, footer or intro.');
    return type;
  }

  /** Stored data validated against today's fields (a stale or broken row falls back to the defaults). */
  private current(key: BlockKey, stored: unknown): Record<string, unknown> {
    if (!stored || typeof stored !== 'object') return withDefaults(key, {});
    const parsed = blockDataSchema(key).safeParse(stored);
    if (!parsed.success) {
      this.logger.warn(`Site block "${key}" has invalid stored data; showing the defaults`);
      return withDefaults(key, {});
    }
    return withDefaults(key, parsed.data);
  }

  private adminView(key: BlockKey, row: { data: unknown; updatedAt: Date } | null): AdminBlockView {
    const type = blockType(key)!;
    return {
      key,
      name: type.name,
      description: type.description,
      fields: type.fields as AdminBlockView['fields'],
      data: this.current(key, row?.data),
      updatedAt: row?.updatedAt.toISOString() ?? null,
      ...(key === 'theme'
        ? {
            palette: resolvePalette(this.current(key, row?.data)),
            presets: Object.fromEntries(Object.entries(PRESETS).map(([name, p]) => [name, p.palette])),
          }
        : {}),
    };
  }

  private async assertImages(key: BlockKey, data: Record<string, unknown>): Promise<void> {
    const refs = imageRefs(blockType(key)!.fields, data);
    if (refs.length === 0) return;
    const found = await this.prisma.mediaAsset.findMany({
      where: { id: { in: [...new Set(refs.map((ref) => ref.id))] }, deletedAt: null },
      select: { id: true },
    });
    const existing = new Set(found.map((r) => r.id));
    const missing = refs.filter((ref) => !existing.has(ref.id));
    if (missing.length > 0) {
      throw new ValidationFailedError(
        missing.map((ref) => ({ path: `data.${ref.path}`, message: 'This image does not exist (it may have been deleted).' })),
      );
    }
  }

  private async mediaById(ids: string[]): Promise<Map<string, MediaView>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.mediaAsset.findMany({ where: { id: { in: [...new Set(ids)] }, deletedAt: null }, select: mediaSelect });
    return new Map(rows.map((row) => [row.id, this.media.view(row)]));
  }
}
