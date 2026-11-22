import { Injectable } from '@nestjs/common';
import { currentRequestContext } from '../../common/request-context.js';
import type { Db } from '../../database/db-client.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

export interface AuditEntry {
  /** Dotted verb, e.g. "auth.login", "admin_user.update". */
  action: string;
  entityType: string;
  entityId?: string | null;
  /** Field changes ({ field: { from, to } }) or a small summary. Never secrets. */
  changes?: Prisma.InputJsonValue;
  /** Defaults to the signed-in admin of the current request. */
  actorId?: string | null;
}

/** Field names that are never written to the audit log, whatever the caller passes. */
const SENSITIVE_FIELDS = /password|token|secret|hash|pepper/i;

/**
 * Writes the append-only audit log (design §13). Actor, IP and request ID come
 * from the current request automatically. Pass a transaction client to make the
 * entry part of the same transaction as the change it records.
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry, db: Db = this.prisma): Promise<void> {
    const context = currentRequestContext();
    await db.auditLog.create({
      data: {
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        changes: entry.changes === undefined ? undefined : stripSensitive(entry.changes),
        adminUserId: entry.actorId === undefined ? (context?.adminId ?? null) : entry.actorId,
        ip: context?.clientIp ?? null,
        requestId: context?.requestId ?? null,
      },
    });
  }
}

/**
 * Builds `{ field: { from, to } }` for the fields that actually changed.
 * Sensitive fields are skipped.
 */
export function diffChanges<T extends Record<string, unknown>>(
  before: T,
  after: Partial<T>,
): Record<string, FieldChange> {
  const changes: Record<string, FieldChange> = {};
  for (const [field, to] of Object.entries(after)) {
    if (to === undefined || SENSITIVE_FIELDS.test(field)) continue;
    const from = before[field];
    if (JSON.stringify(from) !== JSON.stringify(to)) changes[field] = { from: toJson(from), to: toJson(to) };
  }
  return changes;
}

type FieldChange = { from: Prisma.InputJsonValue | null; to: Prisma.InputJsonValue | null };

function toJson(value: unknown): Prisma.InputJsonValue | null {
  if (value === undefined || value === null) return null;
  if (value instanceof Date) return value.toISOString();
  return value as Prisma.InputJsonValue;
}

function stripSensitive(value: Prisma.InputJsonValue): Prisma.InputJsonValue {
  // Values with their own JSON form (Prisma's Decimal, Date) are stored as that form. Walking into a
  // Decimal instead copied its own `constructor` function, which Prisma refuses: creating, deleting
  // or changing the number of a stat failed with a 500 (found by the Phase 13 collection tests).
  if (value !== null && typeof value === 'object' && !Array.isArray(value) && typeof (value as { toJSON?: unknown }).toJSON === 'function') {
    return (value as { toJSON(): Prisma.InputJsonValue }).toJSON();
  }
  if (Array.isArray(value)) return value.map((item) => stripSensitive(item as Prisma.InputJsonValue));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !SENSITIVE_FIELDS.test(key))
        .map(([key, item]) => [key, stripSensitive(item as Prisma.InputJsonValue)]),
    );
  }
  return value;
}
