import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotFoundError } from '../../common/errors/app-error.js';
import { paginated, type PaginationQuery, skipTake } from '../../common/http/pagination.js';
import type { Env } from '../../config/env.schema.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { UnknownMediaError } from './media.errors.js';
import { mediaSelect, type MediaRow, type MediaView, toMediaView } from './media-view.js';

export interface ListMediaQuery extends PaginationQuery {
  q?: string;
}

/**
 * Read access to the media library, so admin screens can pick images.
 * Uploads, alt-text editing and deletion arrive in Phase 9.
 */
@Injectable()
export class MediaService {
  readonly baseUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<Env, true>,
  ) {
    this.baseUrl = config.get('MEDIA_PUBLIC_BASE_URL', { infer: true });
  }

  view(row: MediaRow): MediaView {
    return toMediaView(row, this.baseUrl);
  }

  async list(query: ListMediaQuery) {
    const where: Prisma.MediaAssetWhereInput = {
      deletedAt: null,
      ...(query.q
        ? { OR: [{ altText: { contains: query.q, mode: 'insensitive' } }, { externalUrl: { contains: query.q } }] }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.mediaAsset.findMany({
        where,
        select: { ...mediaSelect, mimeType: true, createdAt: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        ...skipTake(query),
      }),
      this.prisma.mediaAsset.count({ where }),
    ]);
    return paginated(
      rows.map((row) => ({ ...this.view(row), source: row.source, mimeType: row.mimeType, createdAt: row.createdAt })),
      total,
      query,
    );
  }

  async get(id: string) {
    const row = await this.prisma.mediaAsset.findFirst({ where: { id, deletedAt: null }, select: mediaSelect });
    if (!row) throw new NotFoundError('Image not found.');
    return this.view(row);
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
}
