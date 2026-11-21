import { createHmac } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotFoundError, ValidationFailedError } from '../../common/errors/app-error.js';
import { paginated, skipTake } from '../../common/http/pagination.js';
import type { Env } from '../../config/env.schema.js';
import type { InquiryStatus, InquiryType, Prisma } from '../../generated/prisma/client.js';
import { OutboxService } from '../../infrastructure/mail/outbox.service.js';
import type { InquiryEmailPayload } from '../../infrastructure/mail/templates.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { ExportInquiriesQuery, ListInquiriesQuery, SubmitInquiryBody, UpdateInquiryBody } from './inquiries.schemas.js';

const detailInclude = {
  category: { select: { slug: true } },
  handledBy: { select: { id: true, name: true } },
  notes: { orderBy: { createdAt: 'asc' }, include: { author: { select: { id: true, name: true } } } },
  emails: { orderBy: { createdAt: 'asc' } },
  _count: { select: { notes: true } },
} satisfies Prisma.InquiryInclude;
type DetailRow = Prisma.InquiryGetPayload<{ include: typeof detailInclude }>;

const summaryInclude = {
  handledBy: { select: { id: true, name: true } },
  _count: { select: { notes: true } },
} satisfies Prisma.InquiryInclude;
type SummaryRow = Prisma.InquiryGetPayload<{ include: typeof summaryInclude }>;

/** Dhaka is UTC+6 all year: date filters follow the office's calendar day. */
const DHAKA_OFFSET = '+06:00';
const EXPORT_LIMIT = 10_000;

export interface ClientContext {
  ip?: string;
  userAgent?: string;
  idempotencyKey?: string;
}

/**
 * Buyer inquiries (design §6, §7.3–7.4, Phase 1 Q2/Q3): public submission with
 * a rate limit, double-submit protection and queued e-mails; the admin inbox
 * with statuses, notes, CSV export and erasure. Personal data never goes into
 * logs or the audit log.
 */
@Injectable()
export class InquiriesService {
  private readonly pepper: string;
  private readonly notifyTo: string[];
  private readonly siteUrl: string | undefined;

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    config: ConfigService<Env, true>,
  ) {
    this.pepper = config.get('SESSION_PEPPER', { infer: true });
    this.notifyTo = config.get('INQUIRY_NOTIFY_TO', { infer: true });
    this.siteUrl = config.get('SITE_URL', { infer: true })?.replace(/\/$/, '');
  }

  // --- Public ------------------------------------------------------------------------------

  async submit(body: SubmitInquiryBody, client: ClientContext) {
    if (client.idempotencyKey) {
      const existing = await this.prisma.inquiry.findUnique({
        where: { idempotencyKey: client.idempotencyKey },
        select: { id: true, createdAt: true },
      });
      if (existing) return { id: existing.id, receivedAt: existing.createdAt.toISOString() };
    }

    const category = body.categorySlug
      ? await this.prisma.productCategory.findFirst({
          where: { slug: body.categorySlug, status: 'PUBLISHED' },
          select: { id: true, name: true },
        })
      : null;
    if (body.categorySlug && !category) {
      throw new ValidationFailedError([{ path: 'categorySlug', message: 'Choose a valid product category.' }]);
    }

    // The honeypot was filled in: keep it (marked as spam) but send nothing.
    const spam = Boolean(body.website?.trim());
    const settings = await this.prisma.siteSettings.findUnique({ where: { id: 1 }, select: { siteName: true, primaryEmail: true } });
    const notifyTo = this.notifyTo.length > 0 ? this.notifyTo : settings?.primaryEmail ? [settings.primaryEmail] : [];

    try {
      const inquiry = await this.prisma.$transaction(async (tx) => {
        const inquiry = await tx.inquiry.create({
          data: {
            type: body.type.toUpperCase() as InquiryType,
            status: spam ? 'SPAM' : 'NEW',
            name: body.name,
            company: body.company,
            email: body.email,
            phone: body.phone,
            country: body.country,
            categoryId: category?.id ?? null,
            categorySnapshot: category?.name ?? null,
            quantity: body.quantity,
            message: body.message,
            consentAt: new Date(),
            consentTextVersion: body.consentTextVersion,
            sourcePath: body.sourcePath ?? null,
            ipHash: client.ip ? this.hashIp(client.ip) : null,
            userAgent: client.userAgent?.slice(0, 512) ?? null,
            idempotencyKey: client.idempotencyKey ?? null,
          },
        });
        if (!spam) {
          const payload: InquiryEmailPayload = {
            inquiryId: inquiry.id,
            type: inquiry.type,
            name: inquiry.name,
            company: inquiry.company,
            email: inquiry.email,
            phone: inquiry.phone,
            country: inquiry.country,
            category: inquiry.categorySnapshot,
            quantity: inquiry.quantity,
            message: inquiry.message,
            receivedAt: inquiry.createdAt.toISOString(),
            siteName: settings?.siteName ?? 'MetaMax Fashions',
            adminUrl: this.siteUrl ? `${this.siteUrl}/admin/inquiries/${inquiry.id}` : null,
          };
          await this.outbox.enqueue(tx, [
            ...(notifyTo.length > 0
              ? [{ kind: 'INQUIRY_NOTIFICATION' as const, to: notifyTo, subject: `New inquiry from ${inquiry.name}`, payload, inquiryId: inquiry.id }]
              : []),
            {
              kind: 'INQUIRY_ACKNOWLEDGEMENT' as const,
              to: [inquiry.email],
              subject: `We received your inquiry`,
              payload,
              inquiryId: inquiry.id,
            },
          ]);
        }
        return inquiry;
      });
      return { id: inquiry.id, receivedAt: inquiry.createdAt.toISOString() };
    } catch (error) {
      // Two identical submissions raced: answer with the one that won.
      if ((error as { code?: string }).code === 'P2002' && client.idempotencyKey) {
        const existing = await this.prisma.inquiry.findUniqueOrThrow({
          where: { idempotencyKey: client.idempotencyKey },
          select: { id: true, createdAt: true },
        });
        return { id: existing.id, receivedAt: existing.createdAt.toISOString() };
      }
      throw error;
    }
  }

  /** The visitor's IP is never stored; only a keyed hash, to spot repeated abuse. */
  private hashIp(ip: string): string {
    return createHmac('sha256', this.pepper).update(`inquiry-ip:${ip}`).digest('hex');
  }

  // --- Admin --------------------------------------------------------------------------------

  async list(query: ListInquiriesQuery) {
    const where = this.where(query);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.inquiry.findMany({ where, include: summaryInclude, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], ...skipTake(query) }),
      this.prisma.inquiry.count({ where }),
    ]);
    return paginated(
      rows.map((row) => this.summary(row)),
      total,
      query,
    );
  }

  async get(id: string) {
    const row = await this.prisma.inquiry.findUnique({ where: { id }, include: detailInclude });
    if (!row) throw new NotFoundError('Inquiry not found.');
    return this.detail(row);
  }

  async update(id: string, body: UpdateInquiryBody) {
    if (body.handledById) {
      const admin = await this.prisma.adminUser.findFirst({ where: { id: body.handledById, isActive: true, deletedAt: null } });
      if (!admin) throw new ValidationFailedError([{ path: 'handledById', message: 'Choose an active admin user.' }]);
    }
    const row = await this.prisma.$transaction(async (tx) => {
      const before = await tx.inquiry.findUnique({ where: { id }, select: { status: true, handledById: true } });
      if (!before) throw new NotFoundError('Inquiry not found.');
      const row = await tx.inquiry.update({
        where: { id },
        data: { status: body.status as InquiryStatus | undefined, handledById: body.handledById },
        include: detailInclude,
      });
      const changes: Record<string, { from: string | null; to: string | null }> = {};
      if (body.status !== undefined && body.status !== before.status) changes.status = { from: before.status, to: body.status };
      if (body.handledById !== undefined && body.handledById !== before.handledById) {
        changes.handledById = { from: before.handledById, to: body.handledById };
      }
      if (Object.keys(changes).length > 0) {
        await this.audit.record({ action: 'inquiry.update', entityType: 'inquiry', entityId: id, changes }, tx);
      }
      return row;
    });
    return this.detail(row);
  }

  async addNote(id: string, body: string, authorId: string) {
    await this.prisma.$transaction(async (tx) => {
      const exists = await tx.inquiry.findUnique({ where: { id }, select: { id: true } });
      if (!exists) throw new NotFoundError('Inquiry not found.');
      const note = await tx.inquiryNote.create({ data: { inquiryId: id, authorId, body } });
      // The note text may hold personal data: the audit log records only that a note was added.
      await this.audit.record({ action: 'inquiry.note', entityType: 'inquiry', entityId: id, changes: { noteId: note.id } }, tx);
    });
    return this.get(id);
  }

  /** Erasure request (GDPR): removes the inquiry with its notes and e-mails. */
  async delete(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.inquiry.findUnique({ where: { id }, select: { type: true, createdAt: true } });
      if (!row) throw new NotFoundError('Inquiry not found.');
      await tx.inquiry.delete({ where: { id } });
      await this.audit.record(
        { action: 'inquiry.delete', entityType: 'inquiry', entityId: id, changes: { type: row.type, receivedAt: row.createdAt.toISOString() } },
        tx,
      );
    });
  }

  async retryEmail(inquiryId: string, emailId: string) {
    const ok = await this.outbox.retry(emailId, inquiryId);
    if (!ok) throw new NotFoundError('No failed e-mail with this id on this inquiry.');
    void this.outbox.processDue();
    return this.get(inquiryId);
  }

  async stats() {
    const [byStatus, recent, emails] = await Promise.all([
      this.prisma.inquiry.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.inquiry.count({
        where: { status: { not: 'SPAM' }, createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
      }),
      this.outbox.counts(),
    ]);
    const counts = Object.fromEntries(
      ['NEW', 'IN_PROGRESS', 'QUOTED', 'CLOSED_WON', 'CLOSED_LOST', 'SPAM'].map((s) => [
        s,
        byStatus.find((r) => r.status === s)?._count._all ?? 0,
      ]),
    );
    return { byStatus: counts, newLast7Days: recent, emails };
  }

  /** CSV for spreadsheets; cells that could run as formulas are neutralised. */
  async exportCsv(query: ExportInquiriesQuery, adminId: string): Promise<{ csv: string; count: number }> {
    const rows = await this.prisma.inquiry.findMany({
      where: this.where(query),
      include: { handledBy: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: EXPORT_LIMIT,
    });
    const header = ['Received', 'Type', 'Status', 'Name', 'Company', 'E-mail', 'Phone', 'Country', 'Category', 'Quantity', 'Message', 'Handled by'];
    const lines = rows.map((r) =>
      [
        r.createdAt.toISOString(),
        r.type,
        r.status,
        r.name,
        r.company,
        r.email,
        r.phone,
        r.country,
        r.categorySnapshot,
        r.quantity,
        r.message,
        r.handledBy?.name,
      ].map(csvCell),
    );
    await this.audit.record({
      action: 'inquiry.export',
      entityType: 'inquiry',
      actorId: adminId,
      changes: { count: rows.length, filters: { ...query } },
    });
    // BOM so Excel reads UTF-8 (names with accents, Bangla text).
    return { csv: `﻿${[header.map(csvCell), ...lines].map((l) => l.join(',')).join('\r\n')}\r\n`, count: rows.length };
  }

  // --- Helpers ----------------------------------------------------------------------------------

  private where(query: ExportInquiriesQuery): Prisma.InquiryWhereInput {
    return {
      ...(query.status ? { status: query.status } : { status: { not: 'SPAM' } }),
      ...(query.type ? { type: query.type } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(`${query.from}T00:00:00${DHAKA_OFFSET}`) } : {}),
              ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999${DHAKA_OFFSET}`) } : {}),
            },
          }
        : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' } },
              { company: { contains: query.q, mode: 'insensitive' } },
              { email: { contains: query.q, mode: 'insensitive' } },
              { message: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
  }

  private summary(row: SummaryRow) {
    return {
      id: row.id,
      type: row.type,
      status: row.status,
      name: row.name,
      company: row.company,
      email: row.email,
      country: row.country,
      category: row.categorySnapshot,
      handledBy: row.handledBy,
      noteCount: row._count.notes,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private detail(row: DetailRow) {
    return {
      ...this.summary(row),
      phone: row.phone,
      quantity: row.quantity,
      message: row.message,
      categorySlug: row.category?.slug ?? null,
      consentAt: row.consentAt.toISOString(),
      consentTextVersion: row.consentTextVersion,
      sourcePath: row.sourcePath,
      userAgent: row.userAgent,
      updatedAt: row.updatedAt.toISOString(),
      notes: row.notes.map((n) => ({ id: n.id, body: n.body, author: n.author, createdAt: n.createdAt.toISOString() })),
      emails: row.emails.map((e) => ({
        id: e.id,
        kind: e.kind,
        to: e.toAddresses,
        status: e.status,
        attempts: e.attempts,
        lastError: e.lastError,
        sentAt: e.sentAt?.toISOString() ?? null,
      })),
    };
  }
}

/** One CSV cell: quoted, quotes doubled, and a leading apostrophe before = + - @ (formula injection). */
export function csvCell(value: string | null | undefined): string {
  let text = (value ?? '').replace(/\r\n?/g, '\n');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
