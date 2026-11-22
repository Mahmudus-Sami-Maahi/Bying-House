import { assertStatusChangeAllowed } from '../../common/auth/publish-rule.js';
import { Injectable } from '@nestjs/common';
import { applyOrder, nextPosition, publishedAtFor } from '../../common/content/ordering.js';
import type { ContentStatus } from '../../common/content/schemas.js';
import { NotFoundError, ValidationFailedError } from '../../common/errors/app-error.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { RevalidationService } from '../../infrastructure/revalidation/revalidation.service.js';
import { AuditService, diffChanges } from '../audit/audit.service.js';
import { mediaSelect, type MediaRow } from '../media/media-view.js';
import { MediaService } from '../media/media.service.js';
import type { CollectionDefinition } from './collection.definition.js';
import { FILTER_COLUMNS } from './collections.definitions.js';

type Row = Record<string, unknown> & { id: string; position: number; status: ContentStatus; publishedAt: Date | null };

/** The subset of a Prisma delegate the generic service uses. */
interface Delegate {
  findMany(args: Record<string, unknown>): Promise<Row[]>;
  findUnique(args: Record<string, unknown>): Promise<Row | null>;
  create(args: Record<string, unknown>): Promise<Row>;
  update(args: Record<string, unknown>): Promise<Row>;
  delete(args: Record<string, unknown>): Promise<Row>;
}

export interface ListOptions {
  status?: ContentStatus;
  filters?: Record<string, string>;
}

/**
 * CRUD + ordering + publishing for one collection, driven by its definition.
 * Every write runs in a transaction with its audit entry, then notifies the website.
 */
@Injectable()
export class CollectionService {
  private readonly include: Record<string, { select: typeof mediaSelect }>;

  constructor(
    readonly def: CollectionDefinition,
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly audit: AuditService,
    private readonly revalidation: RevalidationService,
  ) {
    this.include = Object.fromEntries(
      Object.values(def.mediaRelations ?? {}).map((relation) => [relation, { select: mediaSelect }]),
    );
  }

  async list(options: ListOptions = {}) {
    const rows = await this.delegate().findMany({
      where: { ...(options.status ? { status: options.status } : {}), ...this.filterWhere(options.filters) },
      include: this.include,
      orderBy: this.orderBy(),
    });
    return rows.map((row) => this.view(row));
  }

  async publicList(filters?: Record<string, string>) {
    return this.list({ status: 'PUBLISHED', filters });
  }

  async get(id: string) {
    const row = await this.delegate().findUnique({ where: { id }, include: this.include });
    if (!row) throw new NotFoundError(`${this.def.name} not found.`);
    return this.view(row);
  }

  /** `canPublish`: whether the admin holds content.publish (scripts and imports may publish). */
  async create(body: Record<string, unknown>, status: ContentStatus = 'DRAFT', canPublish = true) {
    assertStatusChangeAllowed(canPublish, status, null);
    await this.assertMedia(body);
    const row = await this.prisma.$transaction(async (tx) => {
      const delegate = this.delegate(tx);
      const position = await nextPosition(delegate as never, this.scopeOf(body));
      const created = await this.catchDuplicate(() =>
        delegate.create({
          data: { ...body, position, status, publishedAt: publishedAtFor(status, null) ?? null },
          include: this.include,
        }),
      );
      await this.audit.record(
        {
          action: `${this.def.key}.create`,
          entityType: this.def.entityType,
          entityId: created.id,
          changes: this.summary(created),
        },
        tx,
      );
      return created;
    });
    this.revalidation.notify([this.def.tag]);
    return this.view(row);
  }

  async update(id: string, body: Record<string, unknown>, status?: ContentStatus, canPublish = true) {
    await this.assertMedia(body);
    const row = await this.prisma.$transaction(async (tx) => {
      const delegate = this.delegate(tx);
      const before = await delegate.findUnique({ where: { id } });
      if (!before) throw new NotFoundError(`${this.def.name} not found.`);
      assertStatusChangeAllowed(canPublish, status, before.status as ContentStatus);

      // Moving to another position scope (e.g. a stat to the other group) appends it there.
      const scopeField = this.def.positionScope?.field;
      const scopeChanged =
        scopeField !== undefined && body[scopeField] !== undefined && body[scopeField] !== before[scopeField];
      const position = scopeChanged
        ? await nextPosition(delegate as never, this.scopeOf({ ...before, ...body }))
        : undefined;

      const updated = await this.catchDuplicate(() =>
        delegate.update({
          where: { id },
          data: {
            ...body,
            ...(position !== undefined ? { position } : {}),
            ...(status !== undefined ? { status, publishedAt: publishedAtFor(status, before.publishedAt) } : {}),
          },
          include: this.include,
        }),
      );
      const changes = diffChanges(before, { ...body, ...(status !== undefined ? { status } : {}) });
      if (Object.keys(changes).length > 0) {
        await this.audit.record(
          { action: `${this.def.key}.update`, entityType: this.def.entityType, entityId: id, changes },
          tx,
        );
      }
      return updated;
    });
    this.revalidation.notify([this.def.tag]);
    return this.view(row);
  }

  async remove(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const delegate = this.delegate(tx);
      const before = await delegate.findUnique({ where: { id } });
      if (!before) throw new NotFoundError(`${this.def.name} not found.`);
      await delegate.delete({ where: { id } });
      await this.audit.record(
        {
          action: `${this.def.key}.delete`,
          entityType: this.def.entityType,
          entityId: id,
          changes: this.summary(before),
        },
        tx,
      );
    });
    this.revalidation.notify([this.def.tag]);
  }

  async reorder(ids: string[], scopeValue?: unknown) {
    const scope = this.def.positionScope ? { [this.def.positionScope.field]: scopeValue } : {};
    await this.prisma.$transaction(async (tx) => {
      await applyOrder(this.delegate(tx) as never, scope, ids);
      await this.audit.record(
        { action: `${this.def.key}.reorder`, entityType: this.def.entityType, changes: { ...scope, ids } },
        tx,
      );
    });
    this.revalidation.notify([this.def.tag]);
    return this.list({
      filters: this.def.positionScope ? { [this.def.positionScope.field]: String(scopeValue) } : undefined,
    });
  }

  // --- helpers ---------------------------------------------------------------

  private delegate(db: unknown = this.prisma): Delegate {
    return (db as Record<string, Delegate>)[this.def.model];
  }

  private orderBy() {
    return this.def.positionScope
      ? [{ [this.def.positionScope.field]: 'asc' }, { position: 'asc' }]
      : [{ position: 'asc' }];
  }

  private scopeOf(data: Record<string, unknown>): Record<string, unknown> {
    const field = this.def.positionScope?.field;
    return field ? { [field]: data[field] } : {};
  }

  private filterWhere(filters: Record<string, string> | undefined): Record<string, unknown> {
    if (!filters) return {};
    const mappers = FILTER_COLUMNS[this.def.key] ?? {};
    return Object.assign(
      {},
      ...Object.entries(filters).map(([name, value]) => (mappers[name] ? mappers[name](value) : { [name]: value })),
    );
  }

  private async assertMedia(body: Record<string, unknown>): Promise<void> {
    for (const field of Object.keys(this.def.mediaRelations ?? {})) {
      if (field in body) await this.media.assertExists([body[field] as string | null], field);
    }
  }

  private view(row: Row): Record<string, unknown> {
    const out: Record<string, unknown> = { ...row };
    for (const relation of Object.values(this.def.mediaRelations ?? {})) {
      const media = row[relation] as MediaRow | null | undefined;
      out[relation] = media ? this.media.view(media) : null;
    }
    for (const key of ['publishedAt', 'createdAt', 'updatedAt']) {
      if (out[key] instanceof Date) out[key] = (out[key] as Date).toISOString();
    }
    return this.def.toView ? this.def.toView(out) : out;
  }

  /** What an audit entry keeps about a created/deleted row: its editable fields. */
  private summary(row: Row): Prisma.InputJsonObject {
    const fields = Object.keys(this.def.fields.shape);
    return Object.fromEntries(
      fields.map((field) => [field, row[field] instanceof Date ? (row[field] as Date).toISOString() : row[field]]),
    ) as Prisma.InputJsonObject;
  }

  private async catchDuplicate<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (error instanceof Error && (error as { code?: string }).code === 'P2002') {
        const field = this.def.uniqueFields?.[0] ?? 'id';
        throw new ValidationFailedError([
          { path: field, message: `This ${field} is already used by another ${this.def.name.toLowerCase()}.` },
        ]);
      }
      throw error;
    }
  }
}
